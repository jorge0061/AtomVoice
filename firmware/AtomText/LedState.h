#pragma once
#include <stdint.h>

namespace atled {
struct Color {
  uint8_t r,g,b;
  constexpr bool operator==(const Color& other) const {return r==other.r&&g==other.g&&b==other.b;}
  constexpr bool operator!=(const Color& other) const {return !(*this==other);}
};
constexpr Color OFF{0,0,0}, PAIRING{28,12,0}, RECEIVING{28,9,0}, READY{0,19,24},
  TYPING{0,20,0}, UPDATE{25,12,0}, BUTTON{20,20,20},
  WINDOWS_DECIMAL{0,0,24}, WINDOWS_HEX{20,0,24}, MAC_UNICODE{0,20,14};
constexpr Color modeColor(int mode) {
  return mode==2?MAC_UNICODE:mode==1?WINDOWS_HEX:WINDOWS_DECIMAL;
}
// The idle color is a *usable authenticated* link indicator, not just a
// physical BLE connection. The pairing window can blink before authentication.
// In-flight/queued text and OTA retain their existing distinct indicators.
constexpr Color status(bool usableLink,bool pairingOpen,uint32_t now,int mode,int transferState,bool updating) {
  if(updating)return UPDATE;
  if(transferState==1)return RECEIVING;
  if(transferState==2)return READY;
  if(transferState==3)return TYPING;
  if(usableLink)return modeColor(mode);
  if(pairingOpen)return (now/400)%2?PAIRING:OFF;
  return OFF;
}
}
