#include <cassert>
#include <cstdio>
#include <string>
#include <vector>
#include <iostream>
#include "../AtomText/ShortcutProtocol.h"
using namespace at1;
std::string b64encode(const std::string& s) {
  const char* t="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string out;
  for(size_t i=0;i<s.size();i+=3){
    size_t n=s.size()-i;
    uint32_t v=(uint8_t)s[i]<<16;
    if(n>1)v|=(uint8_t)s[i+1]<<8;
    if(n>2)v|=(uint8_t)s[i+2];
    out+=t[(v>>18)&63];out+=t[(v>>12)&63];out+=n>1?t[(v>>6)&63]:'=';out+=n>2?t[v&63]:'=';
  }
  return out;
}
std::string packet(unsigned id,unsigned i,unsigned n,const std::string& chunk){return "AT1|"+std::to_string(id)+"|"+std::to_string(i)+"|"+std::to_string(n)+"|"+chunk+"|END";}
Assembly::Result feed(Assembly& a,const std::string& x,uint16_t *out,size_t& count) {
  Frame f{};assert(parse((const uint8_t*)x.data(),x.size(),f));return a.accept(f,out,count);
}
int main(){
  assert(!shortModePress(0)&&!shortModePress(34)&&shortModePress(35)&&shortModePress(799)&&!shortModePress(800)&&!shortModePress(1200));
  assert(!strcmp(encodingStatus(0),"ENC|D")&&!strcmp(encodingStatus(1),"ENC|H")&&!strcmp(encodingStatus(2),"ENC|M"));
  auto command=[](const std::string& s){return encodingCommand(reinterpret_cast<const uint8_t*>(s.data()),s.size());};
  assert(command("CFG|ENC|D")==0&&command("CFG|ENC|H")==1&&command("CFG|ENC|M")==2);
  assert(command("CFG|ENC|X")==-1&&command("CFG|ENC|H|")==-1);
  assert(versionCommand((const uint8_t*)"CFG|VERSION",11));
  assert(!versionCommand((const uint8_t*)"CFG|VERSIONX",12));
  assert(!versionCommand((const uint8_t*)"CFG|VERSIO",10));
  assert(!strcmp(FIRMWARE_VERSION,"VER|C124|OTA1005"));
  // Explicit Windows IME OFF down/hold/up once, settle; no key in Mac mode.
  for(int mode=0;mode<=2;++mode){
    std::vector<unsigned> events;
    auto send=[&](uint8_t mods,uint8_t key){assert(mods==0);events.push_back(key);return true;};
    auto wait=[&](unsigned ms){events.push_back(256+ms);};
    assert(prepareInput(mode,send,wait));
    if(mode==2)assert(events.empty());
    else assert((events==std::vector<unsigned>{0x91,256+IME_HOLD_MS,0,256+IME_SETTLE_MS}));
  }
  // Failed HID report: release is attempted, body must not start.
  for(unsigned fail=1;fail<=2;++fail){
    unsigned calls=0,waits=0;
    assert(!prepareInput(0,[&](uint8_t,uint8_t key){assert(key==(calls?0:0x91));return ++calls!=fail;},[&](unsigned){++waits;}));
    assert(calls==2&&waits==(fail==1?0:1));
  }
  ImeCommand ic;
  auto ime=[&](const char* s){return imeCommand((const uint8_t*)s,strlen(s),ic);};
  assert(ime("CFG|IME|G|123456")&&ic.action=='G'&&ic.id==123456);
  assert(ime("CFG|IME|T|N|123456")&&ic.method=='N');
  assert(ime("CFG|IME|S|0|123456")&&ic.method=='0');
  assert(ime("CFG|IME|T|O|123456")&&ic.method=='O');
  assert(!ime("CFG|IME|S|O|123456")&&!validImeMethod('O'));
  assert(ime("CFG|IME|T|P|123456")&&ic.method=='P');
  assert(ime("CFG|IME|S|Q|123456")&&ic.method=='Q');
  assert(!ime("CFG|IME|T|0|123456")&&!ime("CFG|IME|T|X|123456")&&!ime("CFG|IME|G|023456")&&!ime("CFG|IME|G|12345"));
  for(char method:std::string("LNJUPQ0")){
    std::vector<unsigned> keys;
    auto send=[&](uint8_t mods,uint8_t k){keys.push_back((unsigned(mods)<<8)|k);return true;};
    assert(prepareInput(0,send,[](unsigned){},method));
    if(method=='L')assert((keys==std::vector<unsigned>{0x91,0}));
    if(method=='N')assert((keys==std::vector<unsigned>{0x8b,0}));
    if(method=='J')assert((keys==std::vector<unsigned>{0x88,0,0x35,0}));
    if(method=='U')assert((keys==std::vector<unsigned>{0x88,0,0x435,0}));
    if(method=='P')assert((keys==std::vector<unsigned>{0x90,0,0x35,0}));
    if(method=='Q')assert((keys==std::vector<unsigned>{0x90,0,0x435,0}));
    if(method=='0')assert(keys.empty());
    keys.clear();assert(prepareInput(2,send,[](unsigned){},method)&&keys.empty());
  }
  {
    std::vector<unsigned> keys;
    auto send=[&](uint8_t mods,uint8_t k){assert(mods==0);keys.push_back(k);return true;};
    assert(testImeInput(0,send,[](unsigned){},'O'));
    assert((keys==std::vector<unsigned>{0x90,0}));
    keys.clear();assert(!prepareInput(0,send,[](unsigned){},'O')&&keys.empty());
    assert(!testImeInput(2,send,[](unsigned){},'O')&&keys.empty());
    unsigned calls=0;assert(!prepareInput(0,[&](uint8_t,uint8_t){return ++calls!=1;},[](unsigned){},'P')&&calls==2);
  }
  auto check=[](uint16_t u,bool hex,std::vector<uint8_t> expected){
    auto c=altCode(u,hex);assert(std::vector<uint8_t>(c.keys,c.keys+c.len)==expected);
  };
  // 心 = U+5FC3 = decimal 24515. Hex A-F are main keyboard keys.
  check(u'心',false,{0x5a,0x5c,0x5d,0x59,0x5d});
  check(u'心',true,{0x57,0x5d,0x09,0x06,0x5b});
  check(0x3002,true,{0x57,0x5b,0x62,0x62,0x5a});
  check(0xABCD,true,{0x57,0x04,0x05,0x06,0x07});
  check(0xFFFF,false,{0x5e,0x5d,0x5d,0x5b,0x5d});
  auto mac=[](uint16_t u,std::vector<uint8_t> expected){
    auto c=macCode(u);assert(std::vector<uint8_t>(c.keys,c.keys+c.len)==expected);
  };
  mac(u'心',{0x22,0x09,0x06,0x20}); // 5FC3 on the main keyboard row
  mac(0x3002,{0x20,0x27,0x27,0x1f});
  mac(0x00B1,{0x27,0x27,0x05,0x1e});
  mac(0xABCD,{0x04,0x05,0x06,0x07});

  Assembly a; a.clear();uint16_t out[MAX_CHARS]={};size_t count=0;
  assert(feed(a,"AT1|123456|1|1|QUJDIDEyMw==|END",out,count)==Assembly::READY);
  assert(count==7&&out[0]=='A'&&out[6]=='3');
  const std::string jp=u8"慢性心不全の急性増悪に対して入院加療を開始した。LVEF35%";
  const std::u16string wanted=u"慢性心不全の急性増悪に対して入院加療を開始した。LVEF35%";
  const auto enc=b64encode(jp);
  assert(feed(a,packet(789123,1,2,enc.substr(0,16)),out,count)==Assembly::MORE);
  assert(feed(a,packet(789123,2,2,enc.substr(16)),out,count)==Assembly::READY);
  assert(std::u16string(out,out+count)==wanted);
  // Maximum 300 BMP chars, three transactions (400 byte payload each).
  std::string longjp;for(int i=0;i<300;i++)longjp+=u8"心";const auto longenc=b64encode(longjp);assert(longenc.size()==1200);
  for(unsigned i=1;i<=3;i++)assert(feed(a,packet(555555,i,3,longenc.substr((i-1)*400,400)),out,count)==(i==3?Assembly::READY:Assembly::MORE));
  assert(count==300); for(auto c:out)assert(c==u'心');
  // A frame from another transfer or missing/out-of-order frame never commits.
  assert(feed(a,packet(123456,1,3,longenc.substr(0,400)),out,count)==Assembly::MORE);
  assert(feed(a,packet(123456,3,3,longenc.substr(800)),out,count)==Assembly::BAD);
  assert(feed(a,packet(123456,1,2,enc.substr(0,16)),out,count)==Assembly::MORE);
  assert(feed(a,packet(654321,2,2,enc.substr(16)),out,count)==Assembly::BAD);
  assert(feed(a,packet(123456,1,1,b64encode(u8"A😀")),out,count)==Assembly::BAD);
  assert(feed(a,packet(123456,1,1,b64encode("a\r\nb\t\nc")),out,count)==Assembly::READY);
  assert(std::u16string(out,out+count)==u"a\nb \nc");
  assert(feed(a,packet(123456,1,1,b64encode(std::string(301,'X'))),out,count)==Assembly::BAD);
  assert(feed(a,packet(123456,1,1,"AB=="),out,count)==Assembly::BAD); // noncanonical base64
  assert(feed(a,packet(123456,1,1,"wK8="),out,count)==Assembly::BAD); // overlong UTF-8
  Frame f{};std::string truncated="AT1|123456|1|1|QUJDIDEyMw==|EN";
  assert(!parse((const uint8_t*)truncated.data(),truncated.size(),f));
  for(auto invalid:{"AT1|123456|0|1|QUJD|END","AT1|123456|2|1|QUJD|END","AT1|9999999999999999|1|1|QUJD|END","AT1|123456|1|2|QQ==|END"})assert(!parse((const uint8_t*)invalid,strlen(invalid),f));
  for(int i=0;i<4;i++){
    std::string cmd="CFG|SPEED|"+std::to_string(i);
    assert(speedCommand((const uint8_t*)cmd.data(),cmd.size())==i);
  }
  for(auto cmd:{"CFG|SPEED|4","CFG|SPEED|00","CFG|SPEED|","AT2|123456|1|1|QQ==|END"})
    assert(speedCommand((const uint8_t*)cmd,strlen(cmd))==-1);
  assert(capsCommand((const uint8_t*)"CFG|CAPS",8));
  assert(!capsCommand((const uint8_t*)"CFG|CAPSx",9));
  assert(feed(a,packet(123456,1,1,b64encode(u8"心不全\r\n胸痛なし\n\nLVEF35%")),out,count)==Assembly::READY);
  assert(std::u16string(out,out+count)==u"心不全\n胸痛なし\n\nLVEF35%");
  assert(feed(a,packet(123456,1,1,b64encode("\r\n\n ")),out,count)==Assembly::BAD);
  assert(!allowed('\t')&&!allowed('\r')&&allowed('\n'));
  // Auto and manual modes must be explicit and must never mix within a transfer.
  std::string auto1="AT2|456789|1|1|QUJDIDEyMw==|END";
  assert(parse((const uint8_t*)auto1.data(),auto1.size(),f)&&f.automatic);
  assert(a.accept(f,out,count)==Assembly::READY&&a.automatic&&count==7);
  std::string ap=packet(456790,1,2,enc.substr(0,16));ap[2]='2';
  assert(feed(a,ap,out,count)==Assembly::MORE);
  assert(feed(a,packet(456790,2,2,enc.substr(16)),out,count)==Assembly::BAD);
  assert(feed(a,ap,out,count)==Assembly::MORE);
  std::string ap2=packet(456790,2,2,enc.substr(16));ap2[2]='2';
  assert(feed(a,ap2,out,count)==Assembly::READY&&a.automatic);
  std::string mp=packet(456791,1,2,enc.substr(0,16));
  assert(feed(a,mp,out,count)==Assembly::MORE);
  ap2=packet(456791,2,2,enc.substr(16));ap2[2]='2';
  assert(feed(a,ap2,out,count)==Assembly::BAD);
  RecentAutoIds recent;
  assert(!recent.contains(456789));recent.remember(456789);
  assert(recent.contains(456789)&&!recent.contains(456790));
  for(uint32_t i=100000;i<100032;i++)recent.remember(i);
  assert(!recent.contains(456789)&&recent.contains(100000)&&recent.contains(100031));
  // Invalid/truncated frame fuzz: all arbitrary input lengths must be safe.
  uint32_t seed=42;uint8_t noise[600];
  for(int k=0;k<5000;k++){for(auto& c:noise){seed=seed*1664525u+1013904223u;c=seed>>24;}parse(noise,seed%sizeof(noise),f);}
  std::cout<<"ASCII, Japanese UTF-8, 300 chars, normalization, sequences, truncation, invalid input, AT1/AT2 separation and recent auto IDs speed 0–3, capability, mode button duration/status and newline normalization passed."<<std::endl;
}

