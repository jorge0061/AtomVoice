#include <Arduino.h>
#include <USB.h>
#include <USBHIDKeyboard.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <atomic>
#include <Preferences.h>
#include <BLESecurity.h>
#include "ShortcutProtocol.h"
#include "OtaUpdate.h"
#include "PairingGate.h"
#include <esp_gap_ble_api.h>
#include <mbedtls/aes.h>
#include <memory>
#include <new>
char advName[9]={},deviceUid[13]={};
atpair::Gate pairing;
// Legacy BLE advertising: flags (3) + 128-bit service (18) + complete name (10) = 31 bytes.
static_assert(3+18+2+sizeof(advName)-1<=31, "BLE advertisement exceeds 31 bytes");
#define SERVICE "d4871310-9635-46b5-a117-a516ecaf2900"
#define RX_UUID   "d4871310-9635-46b5-a117-a516ecaf2901"
#define ACK     "d4871310-9635-46b5-a117-a516ecaf2902"
#define SHORT_RX "d4871310-9635-46b5-a117-a516ecaf2903"
#define SHORT_ACK "d4871310-9635-46b5-a117-a516ecaf2904"
#define METRIC "d4871310-9635-46b5-a117-a516ecaf2905"
#define ENCODING_STATE "d4871310-9635-46b5-a117-a516ecaf2906"
#define OTA_STATUS "d4871310-9635-46b5-a117-a516ecaf2907"
#define OTA_WRITE "d4871310-9635-46b5-a117-a516ecaf2908"
#define DEVICE_ID "d4871310-9635-46b5-a117-a516ecaf2909"
// Defer Arduino's early OTA approval: confirm only after reconnection/testing.
extern "C" bool verifyRollbackLater(){return true;}
USBHIDKeyboard kb;
// Shared TinyUSB HID interface; direct reports in turbo mode expose actual USB completion.
USBHID directHid(HID_ITF_PROTOCOL_KEYBOARD);
BLECharacteristic *ack,*shortAck,*metric,*encodingState,*otaStatus;
AtomOta ota;
char otaPublished[64]={};
void publishOta(){if(otaStatus&&strcmp(otaPublished,ota.status)){otaStatus->setValue(ota.status);snprintf(otaPublished,sizeof otaPublished,"%s",ota.status);}}
Preferences encodingPrefs;
bool encodingPrefsReady=false;
uint32_t metricSeq=0;
BLEServer *server;
// Source is protected by guard. State 2 is immutable until button/cancel/expiry.
enum Source { NONE, WEB, SHORTCUT };
Source source=NONE; at1::Assembly assembly; at1::RecentAutoIds recentAuto;
std::atomic<bool> authOk{false};
std::atomic<bool> connected{false};
const int BTN=41, LED=35;
uint16_t buf[300], countChars=0, expected=0, checksum=0, hash16=0;
std::atomic<int> speedIndex{3};
// 0: Windows decimal, 1: Windows hexadecimal, 2: macOS Unicode Hex Input.
std::atomic<int> encodingMode{0};
std::atomic<char> imeMethod{'L'};
at1::ImeCommand pendingImeTest; // guarded; main loop owns USB HID
std::atomic<int> state{0}; // idle, receiving, ready, typing
std::atomic<bool> lost{false};
uint32_t since;
// Called under guard while idle; a full HID transfer always snapshots one mode.
void setEncoding(int mode){
  if(mode<0||mode>2)return;
  bool changed=encodingMode.exchange(mode)!=mode;
  if(changed&&encodingPrefsReady)encodingPrefs.putUChar("mode",mode);
  if(encodingState)encodingState->setValue(at1::encodingStatus(mode));
}
bool allowed(uint16_t u){return at1::allowed(u);}
void resetText(){
  state=3; memset(buf,0,sizeof buf); countChars=expected=checksum=hash16=0;
  assembly.clear();source=NONE;ack->setValue("idle");shortAck->setValue("IDLE");state=0;
}
void shortError(const char* why){
  resetText();shortAck->setValue(why);
}
void readyAck(){
  uint8_t a[]={3,uint8_t(expected),uint8_t(expected>>8),uint8_t(hash16),uint8_t(hash16>>8)};
  ack->setValue(a,sizeof a);since=millis();state=2;
}
SemaphoreHandle_t guard;
class Receiver : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    xSemaphoreTake(guard,portMAX_DELAY);
    parse(c->getData(),c->getLength());
    xSemaphoreGive(guard);
  }
  void parse(uint8_t *p,size_t n){
    if(ota.active()||state>=2||!n||lost||!authOk||!connected||source==SHORTCUT)return;
    if(p[0]==1&&n==5){
      resetText();expected=p[1]|(p[2]<<8);checksum=p[3]|(p[4]<<8);
      if(!expected||expected>300)return;
      source=WEB;state=1;since=millis();return;
    }
    if(state!=1||source!=WEB)return;
    if(p[0]==2&&n>=3&&n<=19&&(n%2)){
      for(size_t i=1;i<n;i+=2){
        uint16_t u=p[i]|(p[i+1]<<8);
        if(countChars>=expected||!allowed(u)){resetText();return;}
        hash16=hash16*31+u;buf[countChars++]=u;
      }
      since=millis();return;
    }
    if(p[0]==3&&n==1&&countChars==expected&&checksum==hash16){
      readyAck();
    }else resetText();
  }
};
class ShortcutReceiver : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    xSemaphoreTake(guard,portMAX_DELAY);
    if(ota.active()){c->setValue("");xSemaphoreGive(guard);return;}
    // Speed changes are authenticated and accepted only when no text is queued.
    // Optional firmware identification; preserve the BLE name, UUIDs and CAPS.
    if(at1::versionCommand(c->getData(),c->getLength())){
      if(authOk&&connected&&!lost&&state==0)shortAck->setValue(at1::FIRMWARE_VERSION);
      c->setValue("");xSemaphoreGive(guard);return;
    }
    // Same-service identity query for iOS GATT caches predating DEVICE_ID.
    // It never types or changes configuration.
    if(c->getLength()==10&&!memcmp(c->getData(),"CFG|DEVICE",10)){
      if(authOk&&connected&&!lost&&state==0){
        char idValue[32];snprintf(idValue,sizeof idValue,"DEV|%s|%s",deviceUid,advName);shortAck->setValue(idValue);
      }
      c->setValue("");xSemaphoreGive(guard);return;
    }
    at1::ImeCommand ime;
    if(at1::imeCommand(c->getData(),c->getLength(),ime)){
      if(authOk&&connected&&!lost&&state==0){
        char reply[48];const char method=ime.action=='G'?imeMethod.load():ime.method;
        if(ime.action=='G'){
          snprintf(reply,sizeof reply,"IME|G|%c|%lu|OK",method,(unsigned long)ime.id);
          shortAck->setValue(reply);
        }else if(encodingMode.load()==2||!bool(USB)){
          snprintf(reply,sizeof reply,"IME|%c|%c|%lu|ERR",ime.action,method,(unsigned long)ime.id);
          shortAck->setValue(reply);
        }else if(ime.action=='S'){
          const bool ok=encodingPrefsReady&&encodingPrefs.putUChar("ime",uint8_t(method))==1;
          if(ok)imeMethod=method;
          snprintf(reply,sizeof reply,"IME|S|%c|%lu|%s",method,(unsigned long)ime.id,ok?"OK":"ERR");
          shortAck->setValue(reply);
        }else{
          // No HID inside the BLE callback. Reserve the idle state for the test.
          pendingImeTest=ime;state=3;
          snprintf(reply,sizeof reply,"IME|T|%c|%lu|WAIT",method,(unsigned long)ime.id);
          shortAck->setValue(reply);
        }
      }
      c->setValue("");xSemaphoreGive(guard);return;
    }
    if(at1::capsCommand(c->getData(),c->getLength())){
      if(authOk&&connected&&!lost&&state==0)shortAck->setValue("CAPS|LF|4|ENC3|BTN");
      c->setValue("");xSemaphoreGive(guard);return;
    }
    const int encoding=at1::encodingCommand(c->getData(),c->getLength());
    if(encoding>=0){
      if(authOk&&connected&&!lost&&state==0){
        setEncoding(encoding);
        shortAck->setValue(at1::encodingStatus(encoding));
      }
      c->setValue("");xSemaphoreGive(guard);return;
    }
    const int speed=at1::speedCommand(c->getData(),c->getLength());
    if(speed>=0){
      if(authOk&&connected&&!lost&&state==0){
        speedIndex=speed;
        char status[10];snprintf(status,sizeof(status),"SPEED|%d",speed);
        shortAck->setValue(status);
      }
      c->setValue("");xSemaphoreGive(guard);return;
    }
    // A complete message waiting for physical confirmation is never overwritten.
    if(authOk&&connected&&!lost&&state<2&&source!=WEB){
      at1::Frame frame;
      if(!at1::parse(c->getData(),c->getLength(),frame))shortError("ERROR|FRAME");
      else if(recentAuto.contains(frame.id)){
        // A duplicate is never allowed to start typing again or replace another transfer.
        if(state==0)shortAck->setValue("ERROR|DUPLICATE_ID");
      }else{
        size_t n=0;auto r=assembly.accept(frame,buf,n);
        if(r==at1::Assembly::BAD)shortError("ERROR|DATA_OR_SEQUENCE");
        else{
          source=SHORTCUT;since=millis();state=1;
          char status[48];
          if(r==at1::Assembly::MORE){
            snprintf(status,sizeof(status),"PART|%lu|%u|%u",(unsigned long)frame.id,frame.index,frame.total);
            shortAck->setValue(status);
          }else{
            countChars=expected=n;hash16=0;
            for(size_t i=0;i<n;i++)hash16=hash16*31+buf[i];
            checksum=hash16;
            if(frame.automatic)recentAuto.remember(frame.id);
            readyAck();
            snprintf(status,sizeof(status),frame.automatic?"AUTO_READY|%lu|%u":"READY|%lu|%u",(unsigned long)frame.id,(unsigned)n);
            shortAck->setValue(status);
          }
        }
      }
    }
    // The GATT write response does not prove acceptance; read SHORT_ACK or LED.
    c->setValue("");xSemaphoreGive(guard);
  }
};
class OtaReceiver : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    xSemaphoreTake(guard,portMAX_DELAY);
    if(authOk&&connected&&!lost){
      ota.command(c->getData(),c->getLength(),state==0,millis());
      publishOta();
    }
    c->setValue("");xSemaphoreGive(guard);
  }
};
// Read the pre-existing bond database BEFORE security negotiation begins.
// iOS may use a resolvable private address, so also resolve it with the
// peer's stored IRK (Bluetooth ah function). Address resolution is only a
// routing/admission hint; existing encrypted link keys remain mandatory.
esp_bd_addr_t peerAddress{};
bool resolvesRpa(const uint8_t *address,const uint8_t *irk){
  if((address[0]&0xC0)!=0x40)return false;
  uint8_t key[16],in[16]={},out[16]={};
  // Bluedroid stores the SMP IRK least-significant octet first; mbedTLS
  // expects the AES key in conventional (most-significant-first) order.
  for(int i=0;i<16;i++)key[i]=irk[15-i];
  memcpy(in+13,address,3);
  mbedtls_aes_context ctx;mbedtls_aes_init(&ctx);
  int rc=mbedtls_aes_setkey_enc(&ctx,key,128);
  if(!rc)rc=mbedtls_aes_crypt_ecb(&ctx,MBEDTLS_AES_ENCRYPT,in,out);
  mbedtls_aes_free(&ctx);
  return !rc&&!memcmp(out+13,address+3,3);
}
bool knownBond(const uint8_t *address){
  int count=esp_ble_get_bond_device_num();
  if(count<=0||count>32)return false;
  std::unique_ptr<esp_ble_bond_dev_t[]> list(new(std::nothrow) esp_ble_bond_dev_t[count]{});
  if(!list||esp_ble_get_bond_device_list(&count,list.get())!=ESP_OK)return false;
  for(int i=0;i<count;i++){
    const auto &b=list[i];
    if(!memcmp(address,b.bd_addr,6))return true;
    if((b.bond_key.key_mask&ESP_LE_KEY_PID)&&
       (!memcmp(address,b.bond_key.pid_key.static_addr,6)||resolvesRpa(address,b.bond_key.pid_key.irk)))return true;
  }
  return false;
}
void rejectPeer(){
  authOk=false;
  if(connected)esp_ble_gap_disconnect(peerAddress);
}
class Link : public BLEServerCallbacks {
  void onConnect(BLEServer*,esp_ble_gatts_cb_param_t* p) override {
    authOk=false;
    memcpy(peerAddress,p->connect.remote_bda,6);connected=true;
    if(!pairing.begin(knownBond(peerAddress),millis()))rejectPeer();
  }
  void onDisconnect(BLEServer*) override {authOk=false;connected=false;lost=true;}
};
class Security : public BLESecurityCallbacks {
  // No display/keypad: LE Secure Connections Just Works. Do not accept a
  // passkey or numeric comparison request in this mode.
  uint32_t onPassKeyRequest() override {rejectPeer();return UINT32_MAX;}
  void onPassKeyNotify(uint32_t) override {rejectPeer();}
  bool onSecurityRequest() override {return connected&&pairing.security(millis());}
  bool onConfirmPIN(uint32_t) override {return false;} // never silently confirm numeric comparison
  void onAuthenticationComplete(esp_ble_auth_cmpl_t e) override {
    const bool secure=e.success&&(e.auth_mode&ESP_LE_AUTH_REQ_SC_ONLY)&&(e.auth_mode&ESP_LE_AUTH_BOND);
    const bool needsWindow=pairing.needsWindow();
    authOk=connected&&pairing.authenticated(secure,millis());
    if(authOk){
      if(needsWindow)pairing.accept(); // one new bond per physical activation
      else pairing.close(); // a known peer reconnecting closes an unused window
    }else{
      // Do not delete the user's existing bond after a failed reconnect.
      // If the stack wrote an unauthorized *new* bond, remove only that peer.
      if(e.success&&!pairing.known.load())esp_ble_remove_bond_device(e.bd_addr);
      esp_ble_gap_disconnect(e.bd_addr);
    }
  }
};
// Just Works has no passkey callback. Key-distribution events are the
// evidence of fresh pairing (including attempts to replace an old bond).
// Encryption using the existing stored LTK does not distribute new keys.
void pairingGap(esp_gap_ble_cb_event_t event,esp_ble_gap_cb_param_t*){
  if(event==ESP_GAP_BLE_KEY_EVT&&connected&&!pairing.newPairing(millis()))rejectPeer();
}
void setup(){
  pinMode(BTN,INPUT_PULLUP);guard=xSemaphoreCreateMutex();
  encodingPrefsReady=encodingPrefs.begin("atom-mode",false);
  if(encodingPrefsReady){
    int saved=encodingPrefs.isKey("mode")?encodingPrefs.getUChar("mode",0):(encodingPrefs.getBool("hex",false)?1:0);
    encodingMode=(saved>=0&&saved<=2)?saved:0;
    const char stored=char(encodingPrefs.getUChar("ime",'L'));if(at1::validImeMethod(stored))imeMethod=stored;
  }
  kb.begin();USB.begin();
  atpair::identityFromEspMac(ESP.getEfuseMac(),deviceUid,advName);
  BLEDevice::init(advName);BLEDevice::setMTU(517);
  BLEDevice::setEncryptionLevel(ESP_BLE_SEC_ENCRYPT);
  BLEDevice::setSecurityCallbacks(new Security());
  BLEDevice::setCustomGapHandler(pairingGap);
  auto security=new BLESecurity();
  security->setCapability(ESP_IO_CAP_NONE);security->setKeySize(16);
  security->setAuthenticationMode(ESP_LE_AUTH_REQ_SC_BOND);
  security->setInitEncryptionKey(ESP_BLE_ENC_KEY_MASK|ESP_BLE_ID_KEY_MASK);
  security->setRespEncryptionKey(ESP_BLE_ENC_KEY_MASK|ESP_BLE_ID_KEY_MASK);
  server=BLEDevice::createServer();server->setCallbacks(new Link());
  auto svc=server->createService(BLEUUID(SERVICE),36);
  ack=svc->createCharacteristic(ACK,BLECharacteristic::PROPERTY_READ);
  ack->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  shortAck=svc->createCharacteristic(SHORT_ACK,BLECharacteristic::PROPERTY_READ);
  shortAck->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  metric=svc->createCharacteristic(METRIC,BLECharacteristic::PROPERTY_READ);
  metric->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  metric->setValue("METRIC|0|0|0|0|0|IDLE");
  encodingState=svc->createCharacteristic(ENCODING_STATE,BLECharacteristic::PROPERTY_READ);
  encodingState->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  encodingState->setValue(at1::encodingStatus(encodingMode.load()));
  auto rx=svc->createCharacteristic(RX_UUID,BLECharacteristic::PROPERTY_WRITE);
  rx->setAccessPermissions(ESP_GATT_PERM_WRITE_ENCRYPTED);rx->setCallbacks(new Receiver());
  auto shortRx=svc->createCharacteristic(SHORT_RX,BLECharacteristic::PROPERTY_WRITE);
  shortRx->setAccessPermissions(ESP_GATT_PERM_WRITE_ENCRYPTED);shortRx->setCallbacks(new ShortcutReceiver());
  // Append OTA attributes without changing the existing text protocol or identity.
  otaStatus=svc->createCharacteristic(OTA_STATUS,BLECharacteristic::PROPERTY_READ);
  otaStatus->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  auto otaWrite=svc->createCharacteristic(OTA_WRITE,BLECharacteristic::PROPERTY_WRITE);
  otaWrite->setAccessPermissions(ESP_GATT_PERM_WRITE_ENCRYPTED);otaWrite->setCallbacks(new OtaReceiver());
  auto identity=svc->createCharacteristic(DEVICE_ID,BLECharacteristic::PROPERTY_READ);
  identity->setAccessPermissions(ESP_GATT_PERM_READ_ENCRYPTED);
  char idValue[32];snprintf(idValue,sizeof idValue,"DEV|%s|%s",deviceUid,advName);identity->setValue(idValue);
  ota.setupStatus(millis());publishOta();
  resetText();svc->start();auto adv=BLEDevice::getAdvertising();
  // Put the complete local name directly in the primary advertisement, not just
  // in the scan response, so even passive scanners can identify the peripheral.
  // Retain the service UUID in the same packet for Bluefy's service filter.
  BLEAdvertisementData primary;
  primary.setFlags(ESP_BLE_ADV_FLAG_GEN_DISC|ESP_BLE_ADV_FLAG_BREDR_NOT_SPT);
  primary.setName(advName);
  primary.setCompleteServices(BLEUUID(SERVICE));
  BLEAdvertisementData response;
  response.setName(advName);
  adv->setScanResponse(true);
  adv->setAdvertisementData(primary);
  adv->setScanResponseData(response);
  adv->start();
}
// Standard 12ms, medium 5ms, fast 2ms, turbo (no artificial delay).
const int waits[]={12,5,2,0};
void idleLed(){
  const int mode=encodingMode.load();
  if(mode==2)rgbLedWrite(LED,0,20,14);          // teal: macOS Unicode
  else if(mode==1)rgbLedWrite(LED,20,0,24);     // magenta: Windows hexadecimal
  else rgbLedWrite(LED,0,0,24);                 // blue: Windows decimal
}
// Preserve the previous key-down/key-up sequence, but do not sleep between
// reports: TinyUSB waits for each report completion and returns a real error.
bool sendKeyReport(uint8_t modifiers,uint8_t key){
  hid_keyboard_report_t report{};
  report.modifier=modifiers;report.keycode[0]=key;
  return directHid.SendReport(HID_REPORT_ID_KEYBOARD,&report,sizeof(report));
}
bool turboChar(uint16_t u,int mode){
  if(u<127){
    uint8_t code=KeyboardLayout_en_US[u];
    uint8_t mods=0;
    if(code&0x80){mods|=KEYBOARD_MODIFIER_LEFTSHIFT;code&=~0x80;}
    if(code&0x40){mods|=KEYBOARD_MODIFIER_RIGHTALT;code&=~0x40;}
    return code&&sendKeyReport(mods,code)&&sendKeyReport(0,0);
  }
  const auto code=mode==2?at1::macCode(u):at1::altCode(u,mode==1);
  constexpr uint8_t alt=KEYBOARD_MODIFIER_LEFTALT;
  if(!sendKeyReport(alt,0))return false;
  for(size_t i=0;i<code.len;++i){
    const uint8_t k=code.keys[i];
    if(!sendKeyReport(alt,k)||!sendKeyReport(alt,0))return false;
  }
  return sendKeyReport(0,0);
}
uint16_t typeText(bool shortcut,bool automatic=false){
  const int selected=speedIndex.load(),w=waits[selected],mode=encodingMode.load();uint16_t i=0;
  auto mayType=[&](){return (shortcut||!lost)&&digitalRead(BTN)&&(!automatic||bool(USB));};
  // Once for each accepted transfer, at every speed, never at boot/connect.
  if(!countChars||!mayType())return 0;
  if(!at1::prepareInput(mode,sendKeyReport,[](unsigned ms){delay(ms);},imeMethod.load()))return 0;
  for(;i<countChars&&mayType();++i){
    uint16_t u=buf[i];
    if(selected==3){
      if(!turboChar(u,mode))break;
      continue;
    }
    if(u<127){kb.write((uint8_t)u);delay(selected?2*w:25);continue;}
    const auto code=mode==2?at1::macCode(u):at1::altCode(u,mode==1);
    kb.press(KEY_LEFT_ALT);delay(selected?w:15);
    for(size_t j=0;j<code.len;++j){
      uint8_t k=code.keys[j];
      kb.pressRaw(k);delay(w);kb.releaseRaw(k);delay(w);
    }
    kb.releaseAll();delay(selected?w:22);
  }
  if(selected==3)sendKeyReport(0,0);else kb.releaseAll();return i;
}
// Timing is local to the device: excludes BLE transfer and manual wait.
void publishMetric(int speed,uint16_t attempted,uint16_t total,uint32_t elapsed,const char* result){
  char report[80];
  snprintf(report,sizeof report,"METRIC|%lu|%d|%u|%u|%lu|%s",
    (unsigned long)++metricSeq,speed,(unsigned)attempted,(unsigned)total,(unsigned long)elapsed,result);
  metric->setValue(report);
}
void loop(){
  static int last=-1,lastEncoding=-1;static bool armed=false;
  xSemaphoreTake(guard,portMAX_DELAY);
  if(lost.exchange(false)){pendingImeTest={};if(source!=SHORTCUT)resetText();BLEDevice::startAdvertising();}
  // Expire the pairing window even if a central has connected but not authenticated.
  if(pairing.opened.load()&&!pairing.open(millis())){
    pairing.close();if(connected&&!authOk&&pairing.needsWindow())rejectPeer();
    last=-1;
  }
  const bool wasOta=ota.active();
  ota.poll(millis(),!digitalRead(BTN),authOk&&connected&&!lost);
  publishOta();
  if(wasOta||ota.active()){
    // Never process text, change modes, or run USB HID while updating.
    if(ota.active())rgbLedWrite(LED,25,12,0);else idleLed();
    xSemaphoreGive(guard);last=-1;delay(10);return;
  }
  if(pendingImeTest.action=='T'){
    const auto test=pendingImeTest;pendingImeTest={};
    const int mode=encodingMode.load();
    const bool can=state==3&&authOk&&connected&&!lost&&bool(USB)&&mode!=2;
    xSemaphoreGive(guard);
    const bool ok=can&&at1::testImeInput(mode,sendKeyReport,[](unsigned ms){delay(ms);},test.method);
    xSemaphoreTake(guard,portMAX_DELAY);
    if(authOk&&connected&&!lost){
      char reply[48];snprintf(reply,sizeof reply,"IME|T|%c|%lu|%s",test.method,(unsigned long)test.id,ok?"OK":"ERR");
      shortAck->setValue(reply);
    }
    state=0;xSemaphoreGive(guard);delay(10);return;
  }
  if((state==1||state==2)&&millis()-since>30000)resetText();
  int s=state;
  if(s==0&&lastEncoding!=encodingMode.load()){idleLed();lastEncoding=encodingMode.load();}
  // A slow amber blink is exclusively the new-pairing window indicator.
  if(s==0&&pairing.open(millis())){if((millis()/400)%2)rgbLedWrite(LED,28,12,0);else rgbLedWrite(LED,0,0,0);}
  if(s!=last){
    if(s==0)idleLed();else if(s==1)rgbLedWrite(LED,28,9,0);else rgbLedWrite(LED,0,19,24);
    last=s;armed=false;
  }
  bool go=false;bool shortcut=false;bool autoGo=false;uint32_t autoId=0;uint16_t autoCount=0;
  if(s==0 && !digitalRead(BTN)){
    state=3;
    xSemaphoreGive(guard);
    uint32_t t=millis();
    while(!digitalRead(BTN)){
      if(millis()-t>=atpair::HOLD_MS&&!connected)rgbLedWrite(LED,28,12,0);
      else if(millis()-t>900)rgbLedWrite(LED,20,20,20);
      delay(10);
    }
    uint32_t dt=millis()-t;
    xSemaphoreTake(guard,portMAX_DELAY);
    if(at1::shortModePress(dt))setEncoding((encodingMode.load()+1)%3);
    // Only a physical idle/disconnected long press opens the window. OTA's
    // one-second confirmation and ordinary short-press mode switch stay intact.
    else if(dt>=atpair::HOLD_MS&&!connected)pairing.start(millis());
    // Preserve the most recent transfer ACK. A mode change is not a transfer.
    state=0;xSemaphoreGive(guard);
    idleLed();last=-1;delay(100);return;
  }
  if(s==1&&source==SHORTCUT&&!digitalRead(BTN)){
    state=3;xSemaphoreGive(guard);
    while(!digitalRead(BTN))delay(10);
    xSemaphoreTake(guard,portMAX_DELAY);resetText();xSemaphoreGive(guard);last=-1;return;
  }
  if(s==2&&source==SHORTCUT&&assembly.automatic){
    // The AT2 final frame authorizes exactly one automatic attempt. Never wait
    // for a later USB connection, and never restart an interrupted transfer.
    autoGo=true;shortcut=true;go=true;autoId=assembly.id;autoCount=countChars;state=3;
  }else if(s==2){
    if(digitalRead(BTN))armed=true;
    else if(armed){delay(25);if(!digitalRead(BTN)){shortcut=(source==SHORTCUT);state=3;go=true;}}
  }
  xSemaphoreGive(guard);
  if(go&&autoGo){
    uint16_t attempted=0;uint32_t elapsed=0;const int selected=speedIndex.load();
    bool usbAtStart=bool(USB);
    if(usbAtStart&&digitalRead(BTN)){
      rgbLedWrite(LED,0,20,0);const uint32_t t=millis();attempted=typeText(true,true);elapsed=millis()-t;
    }
    xSemaphoreTake(guard,portMAX_DELAY);
    publishMetric(selected,attempted,autoCount,elapsed,!usbAtStart?"NO_USB":attempted==autoCount?"DONE":"STOP");
    resetText();
    char status[48];
    snprintf(status,sizeof(status),!usbAtStart?"NO_USB|%lu|%u":(attempted==autoCount?"HID_DONE|%lu|%u":"HID_STOP|%lu|%u"),(unsigned long)autoId,(unsigned)attempted);
    shortAck->setValue(status);
    xSemaphoreGive(guard);
    while(!digitalRead(BTN))delay(10);delay(80);last=-1;
  }else if(go){
    uint32_t start=millis();
    while(!digitalRead(BTN)&&millis()-start<800)delay(5);
    const int selected=speedIndex.load();const uint16_t total=countChars;
    uint16_t attempted=0;uint32_t elapsed=0;const char* result="CANCEL";
    if(millis()-start<800&&(shortcut||!lost)){
      rgbLedWrite(LED,0,20,0);delay(180);
      const uint32_t t=millis();attempted=typeText(shortcut);elapsed=millis()-t;
      result=attempted==total?"DONE":"STOP";
    }
    xSemaphoreTake(guard,portMAX_DELAY);publishMetric(selected,attempted,total,elapsed,result);resetText();xSemaphoreGive(guard);
    while(!digitalRead(BTN))delay(10);delay(80);last=-1;
  }
  delay(10);
}

