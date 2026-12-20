#pragma once
#include <stdint.h>
#include <atomic>
#include <stdio.h>

namespace atpair {
constexpr uint32_t HOLD_MS=3000, WINDOW_MS=60000;
// Model separable from ESP BLE callbacks so timeout and authentication policy
// can be tested on the host. No connection, reboot or software command opens it.
struct Gate {
  std::atomic<uint32_t> openedAt{0};
  std::atomic<bool> opened{false}, known{false}, fresh{false}, rejected{false};
  bool open(uint32_t now) const {return opened.load()&&uint32_t(now-openedAt.load())<WINDOW_MS;}
  void start(uint32_t now){openedAt=now;opened=true;}
  void close(){opened=false;}
  bool begin(bool priorBond,uint32_t now){
    known=priorBond;fresh=false;rejected=false;
    if(!priorBond&&!open(now)){rejected=true;return false;}
    return true;
  }
  bool security(uint32_t now) const {return !rejected&&(known||open(now));}
  bool newPairing(uint32_t now){
    fresh=true;
    if(!open(now)){rejected=true;return false;}
    return !rejected;
  }
  bool authenticated(bool secure,uint32_t now){
    // Fresh key negotiation is allowed only within the physical window.
    // A previous bond is not permission to create a replacement bond outside it.
    return secure&&!rejected&&((known&&!fresh)||open(now));
  }
  bool needsWindow() const {return !known||fresh;}
  void accept(){known=true;fresh=false;close();}
};
inline void identity(uint64_t mac,char (&uid)[13],char (&name)[9]){
  snprintf(uid,sizeof uid,"%012llX",(unsigned long long)(mac&0xFFFFFFFFFFFFULL));
  snprintf(name,sizeof name,"AV%.6s",uid+6);
}
// ESP.getEfuseMac() copies MAC bytes into a little-endian uint64_t.
// Reverse those bytes before taking the device-specific (not vendor) suffix.
inline void identityFromEspMac(uint64_t raw,char (&uid)[13],char (&name)[9]){
  uint64_t canonical=0;for(unsigned i=0;i<6;i++)canonical=(canonical<<8)|((raw>>(8*i))&0xFFULL);
  identity(canonical,uid,name);
}
}
