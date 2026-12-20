#pragma once
#include "OtaProtocol.h"
#include "OtaPublicKey.h"
#include "OtaVersion.h"
#include <esp_ota_ops.h>
#include <mbedtls/pk.h>
#include <mbedtls/sha256.h>
#include <stdio.h>

class AtomOta {
public:
 enum Phase { IDLE, WAIT_BUTTON, WRITING, REBOOT };
 Phase phase=IDLE;
 bool pending=false;
 uint32_t bootAt=0, deadline=0, buttonAt=0, target=0, total=0, written=0;
 bool buttonHeld=false,shaActive=false,handleActive=false;
 esp_ota_handle_t handle=0;
 const esp_partition_t *partition=nullptr;
 mbedtls_sha256_context hash{};
 uint8_t expected[32]{};
 char status[64]{};

 AtomOta(){version();}
 void version(){snprintf(status,sizeof status,"V|%u|%s",(unsigned)ATOM_OTA_BUILD,pending?"PENDING":"OK");}
 bool active() const{return phase!=IDLE;}
 bool expired(uint32_t now)const{return (int32_t)(now-deadline)>=0;}
 void setupStatus(uint32_t now){
  esp_ota_img_states_t st;
  if(esp_ota_get_state_partition(esp_ota_get_running_partition(),&st)==ESP_OK&&st==ESP_OTA_IMG_PENDING_VERIFY){
   if(esp_ota_check_rollback_is_possible()){pending=true;bootAt=now;}
   else esp_ota_mark_app_valid_cancel_rollback(); // Initial USB install; no valid prior slot.
  }
  version();
 }
 void abort(const char *why){
  if(handleActive)esp_ota_abort(handle);
  if(shaActive)mbedtls_sha256_free(&hash);
  handleActive=shaActive=false;phase=IDLE;buttonHeld=false;buttonAt=0;partition=nullptr;
  written=total=target=0;
  snprintf(status,sizeof status,"ERR|%s",why);
 }
 bool verify(const uint8_t*p,const ota1::Manifest&m){
  uint8_t digest[32];
  if(mbedtls_sha256(p,ota1::MANIFEST_SIZE,digest,0)!=0)return false;
  mbedtls_pk_context key;mbedtls_pk_init(&key);
  const int parsed=mbedtls_pk_parse_public_key(&key,(const unsigned char*)OTA_PUBLIC_KEY,sizeof OTA_PUBLIC_KEY);
  const bool ok=parsed==0&&mbedtls_pk_can_do(&key,MBEDTLS_PK_ECDSA)&&
   mbedtls_pk_verify(&key,MBEDTLS_MD_SHA256,digest,sizeof digest,m.signature,m.signatureSize)==0;
  mbedtls_pk_free(&key);return ok;
 }
 void command(const uint8_t*p,size_t n,bool idle,uint32_t now){
  if(!n||phase==REBOOT)return;
  if(p[0]==ota1::ABORT&&n==1){if(active())abort("CANCEL");else version();return;}
  if(p[0]==ota1::CONFIRM&&n==1&&phase==IDLE&&pending&&idle){
   if(esp_ota_mark_app_valid_cancel_rollback()==ESP_OK){pending=false;version();}
   else snprintf(status,sizeof status,"ERR|CONFIRM");
   return;
  }
  if(p[0]==ota1::ROLLBACK&&n==1&&phase==IDLE&&pending&&idle){
   esp_ota_mark_app_invalid_rollback_and_reboot();snprintf(status,sizeof status,"ERR|ROLLBACK");return;
  }
  if(p[0]==ota1::BEGIN){
   if(active()||!idle||pending){if(!active())snprintf(status,sizeof status,"ERR|BUSY");return;}
   ota1::Manifest m{};
   if(!ota1::manifest(p+1,n-1,ATOM_OTA_BUILD,m)||!verify(p+1,m)){abort("SIGNATURE");return;}
   partition=esp_ota_get_next_update_partition(nullptr);
   if(!partition||partition==esp_ota_get_running_partition()||m.size>partition->size){abort("PARTITION");return;}
   target=m.build;total=m.size;written=0;memcpy(expected,m.digest,32);phase=WAIT_BUTTON;
   deadline=now+60000;buttonHeld=false;buttonAt=0;snprintf(status,sizeof status,"WAIT|%u",(unsigned)target);return;
  }
  if(p[0]==ota1::DATA&&phase==WRITING){
   if(!ota1::data(p,n,written,total)){abort("OFFSET");return;}
   if(esp_ota_write(handle,p+5,n-5)!=ESP_OK||mbedtls_sha256_update(&hash,p+5,n-5)!=0){abort("WRITE");return;}
   written+=n-5;deadline=now+30000;snprintf(status,sizeof status,"RX|%u",(unsigned)written);return;
  }
  if(p[0]==ota1::END&&n==1&&phase==WRITING){
   uint8_t actual[32];
   if(written!=total||mbedtls_sha256_finish(&hash,actual)!=0||memcmp(actual,expected,32)){abort("HASH");return;}
   mbedtls_sha256_free(&hash);shaActive=false;
   const esp_err_t result=esp_ota_end(handle);handleActive=false;
   if(result!=ESP_OK){abort("IMAGE");return;}
   if(esp_ota_set_boot_partition(partition)!=ESP_OK){abort("BOOT");return;}
   phase=REBOOT;deadline=now+1800;snprintf(status,sizeof status,"REBOOT|%u",(unsigned)target);return;
  }
  if(active())abort("PROTOCOL");else snprintf(status,sizeof status,"ERR|PROTOCOL");
 }
 // Called only while the common firmware mutex is held.
 void poll(uint32_t now,bool buttonDown,bool linkGood){
  if(phase==REBOOT){if(expired(now))esp_restart();return;}
  if(active()&&!linkGood){abort("DISCONNECT");return;}
  if(active()&&expired(now)){abort("TIMEOUT");return;}
  if(phase==WAIT_BUTTON){
   if(buttonDown){if(!buttonHeld){buttonHeld=true;buttonAt=now;}return;}
   if(buttonHeld&&now-buttonAt>=900){
    // The running partition is never written; erase incrementally as bytes arrive.
    if(esp_ota_begin(partition,OTA_WITH_SEQUENTIAL_WRITES,&handle)!=ESP_OK){abort("BEGIN");return;}
    handleActive=true;mbedtls_sha256_init(&hash);shaActive=true;
    if(mbedtls_sha256_starts(&hash,0)!=0){abort("HASH");return;}
    phase=WRITING;deadline=millis()+30000;snprintf(status,sizeof status,"RX|0");
   }
   buttonHeld=false;
  }
  if(pending&&now-bootAt>=300000){
   esp_ota_mark_app_invalid_rollback_and_reboot();
   // If a previous app could not be booted, stay pending rather than claim success.
   bootAt=now;
  }
 }
};
