#include "../AtomText/LedState.h"
#include "../AtomText/PairingGate.h"
#include <cassert>
#include <cstdio>
#include <initializer_list>
int main(){
 using namespace atled;
 atpair::Gate gate;
 // Boot, unauthenticated link and ordinary disconnect are dark.
 assert(status(false,gate.open(0),0,0,0,false)==OFF);
 // Reconnection must light the correct mode even if text state never changed.
 for(int mode=0;mode<3;mode++){
   assert(status(false,false,10,mode,0,false)==OFF);
   assert(status(true,false,11,mode,0,false)==modeColor(mode));
   assert(status(false,false,12,mode,0,false)==OFF);
 }
 // Authentication during either half of the blink must restore the idle mode.
 for(uint32_t t:{100u,500u}){
   gate.start(0);
   assert(status(false,gate.open(t),t,1,0,false)==(t==100?OFF:PAIRING));
   assert(gate.begin(false,t));assert(gate.authenticated(true,t));
   gate.accept();
   assert(status(true,gate.open(t),t,1,0,false)==WINDOWS_HEX);
 }
 // Timeout during either phase and without any text activity ends the blink.
 gate.start(0);
 assert(status(false,gate.open(59700),59700,0,0,false)==PAIRING);
 assert(status(false,gate.open(60000),60000,0,0,false)==OFF);
 // Preserve operation colors and restore the correct independent idle state.
 assert(status(true,false,0,2,1,false)==RECEIVING);
 assert(status(true,false,0,2,2,false)==READY);
 assert(status(true,false,0,2,3,false)==TYPING);
 assert(status(true,false,0,2,0,true)==UPDATE);
 assert(status(true,false,0,2,0,false)==MAC_UNICODE);
 assert(status(false,false,0,2,0,false)==OFF);
 assert(status(false,true,0,2,0,true)==UPDATE);
 puts("LED state: boot, link/authentication, reconnect, pairing blink/expiry, mode changes, transfer and OTA passed.");
}
