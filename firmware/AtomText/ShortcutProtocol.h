#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include "OtaVersion.h"

// Receive ASCII envelopes produced by Apple Shortcuts. The transfer ID and
// sequence protect against accidental mixing, not against malicious senders.
// Actual BLE pairing and encrypted characteristics are configured in the sketch.
namespace at1 {
constexpr size_t MAX_CHARS=300, MAX_B64=1200, MAX_CHUNK=440, MAX_PARTS=20;
struct Frame { uint32_t id; unsigned index,total; const uint8_t *chunk; size_t len; bool automatic; };
// Reject recent completed auto-transfer IDs, even if a sender retries after typing.
// RAM only; fresh random IDs are required for each intentionally initiated send.
struct RecentAutoIds {
  uint32_t ids[32]={}; unsigned cursor=0;
  bool contains(uint32_t id) const {
    for(auto old:ids)if(old==id)return true;
    return false;
  }
  void remember(uint32_t id){ids[cursor]=id;cursor=(cursor+1)%32;}
};
inline int speedCommand(const uint8_t *p,size_t n) {
  if(n!=11||memcmp(p,"CFG|SPEED|",10)||p[10]<'0'||p[10]>'3')return -1;
  return p[10]-'0';
}
// Encoding selector, valid only with an authenticated idle device.
// Button duration is evaluated only in the idle branch of the sketch.
inline bool shortModePress(uint32_t ms){return ms>=35&&ms<800;}
inline const char* encodingStatus(int mode){return mode==2?"ENC|M":mode==1?"ENC|H":"ENC|D";}
inline int encodingCommand(const uint8_t *p,size_t n){
  if(n!=9||memcmp(p,"CFG|ENC|",8))return -1;
  return p[8]=='D'?0:p[8]=='H'?1:p[8]=='M'?2:-1;
}
// Windows Japanese keyboard's explicit IME ON/OFF (HID LANG1/LANG2), not toggles.
// https://learn.microsoft.com/windows-hardware/design/component-guidelines/keyboard-japan-ime
constexpr uint8_t WIN_IME_ON = 0x90;
constexpr uint8_t WIN_IME_OFF = 0x91;
constexpr unsigned IME_HOLD_MS = 100;
constexpr unsigned IME_SETTLE_MS = 80;
constexpr char FIRMWARE_VERSION[] = "VER|C124|OTA" ATOM_STRINGIFY(ATOM_OTA_BUILD);
inline bool versionCommand(const uint8_t *p,size_t n){return n==11&&!memcmp(p,"CFG|VERSION",11);}
// Persist one user-verified method. Never assume a toggle alone means OFF.
// L=dedicated LANG2; N=Muhenkan; J=Kana then JIS toggle; U=Kana then US Alt+grave;
// P=dedicated ON then JIS toggle; Q=dedicated ON then US toggle; 0=manual.
// O is diagnostic-only: never persist ON alone as a pre-input method.
inline bool validImeMethod(char m){return m=='L'||m=='N'||m=='J'||m=='U'||m=='P'||m=='Q'||m=='0';}
inline bool validImeTest(char m){return m=='O'||(m!='0'&&validImeMethod(m));}
struct ImeCommand {char action=0,method=0;uint32_t id=0;};
inline bool imeCommand(const uint8_t *p,size_t n,ImeCommand& out){
  if(n!=16&&n!=18)return false;
  if(memcmp(p,"CFG|IME|",8)||p[9]!='|')return false;
  const char a=p[8];size_t start=10;char m=0;
  if(a=='G'){if(n!=16)return false;}
  else if(a=='T'||a=='S'){if(n!=18||p[11]!='|'||!(a=='T'?validImeTest(p[10]):validImeMethod(p[10])))return false;m=p[10];start=12;}
  else return false;
  uint32_t id=0;for(size_t i=start;i<n;i++){if(p[i]<'0'||p[i]>'9')return false;id=id*10+p[i]-'0';}
  if(id<100000)return false;
  out={a,m,id};return true;
}
template<class Send, class Wait>
inline bool imeKey(uint8_t mods,uint8_t key,Send send,Wait wait){
  const bool pressed=send(mods,key);
  if(pressed)wait(IME_HOLD_MS);
  const bool released=send(0,0); // release even if press failed
  if(!pressed||!released)return false;
  wait(IME_SETTLE_MS);return true;
}
template<class Send, class Wait>
inline bool prepareInput(int mode, Send send, Wait wait,char method='L'){
  if(mode==2)return true; // Never issue a Windows input-mode key on Mac.
  if((mode!=0&&mode!=1)||!validImeMethod(method))return false;
  if(method=='0')return true;
  if(method=='L')return imeKey(0,WIN_IME_OFF,send,wait);
  if(method=='N')return imeKey(0,0x8b,send,wait); // International5 (Muhenkan)
  // Candidate only: validate from both ON and OFF before selecting.
  if(method=='P'||method=='Q'){
    if(!imeKey(0,WIN_IME_ON,send,wait))return false;
    wait(200); // allow the input method to settle before toggling
    return imeKey(method=='Q'?0x04:0,0x35,send,wait);
  }
  return imeKey(0,0x88,send,wait)&&imeKey(method=='U'?0x04:0,0x35,send,wait);
}
template<class Send, class Wait>
inline bool testImeInput(int mode,Send send,Wait wait,char method){
  if(mode!=0&&mode!=1)return false;
  if(method=='O')return imeKey(0,WIN_IME_ON,send,wait);
  return validImeTest(method)&&prepareInput(mode,send,wait,method);
}
// Non-ASCII Windows Alt-code HID keys. Hex starts with keypad plus (0x57).
// Digits use the keypad; A-F use the main keyboard with Alt held.
struct AltCode { uint8_t keys[6]; size_t len; };
inline uint8_t digitKey(unsigned digit){return digit==0?0x62:0x59+digit-1;}
inline AltCode altCode(uint16_t u,bool hex){
  AltCode result{};unsigned base=hex?16:10;uint8_t reversed[5];size_t n=0;
  do{unsigned digit=u%base;reversed[n++]=digit<10?digitKey(digit):0x04+(digit-10);u/=base;}while(u);
  if(hex)result.keys[result.len++]=0x57;
  while(n)result.keys[result.len++]=reversed[--n];
  return result;
}
// macOS Unicode Hex Input: hold Option and type exactly four hexadecimal
// digits on the main keyboard row. Leading zeros are significant.
inline uint8_t mainHexKey(unsigned digit){
  return digit<10?(digit==0?0x27:0x1e + digit - 1):0x04 + (digit-10);
}
inline AltCode macCode(uint16_t u){
  AltCode result{};
  for(int shift=12;shift>=0;shift-=4)result.keys[result.len++]=mainHexKey((u>>shift)&15);
  return result;
}
inline bool capsCommand(const uint8_t *p,size_t n){return n==8&&!memcmp(p,"CFG|CAPS",8);}
inline bool number(const uint8_t *&p,const uint8_t *end,unsigned &n,unsigned max) {
  n=0; if(p==end||*p<'0'||*p>'9')return false;
  do { unsigned d=*p++-'0'; if(n>(max-d)/10 || d>max)return false; n=n*10+d; } while(p<end&&*p>='0'&&*p<='9');
  return p<end&&*p++=='|'&&n>0;
}
inline int b64(char c) {
  if(c>='A'&&c<='Z')return c-'A';
  if(c>='a'&&c<='z')return c-'a'+26;
  if(c>='0'&&c<='9')return c-'0'+52;
  return c=='+'?62:c=='/'?63:-1;
}
inline bool parse(const uint8_t *p,size_t n,Frame &f) {
  if(n<18||n>512||(memcmp(p,"AT1|",4)&&memcmp(p,"AT2|",4))||memcmp(p+n-4,"|END",4))return false;
  f.automatic=p[2]=='2';
  const uint8_t *end=p+n-4; p+=4; unsigned id;
  if(!number(p,end,id,999999)||id<100000||!number(p,end,f.index,MAX_PARTS)||!number(p,end,f.total,MAX_PARTS)||f.index>f.total)return false;
  f.id=id; f.chunk=p; f.len=end-p;
  if(!f.len||f.len>MAX_CHUNK||f.len%4)return false;
  for(size_t i=0;i<f.len;i++)if(b64(p[i])<0 && !(p[i]=='='&&f.index==f.total&&i>=f.len-2))return false;
  return true;
}
inline bool allowed(uint16_t u) {
  return u=='\n'||(u>=32&&u<=126)||(u>=0x3000&&u<=0x30ff)||(u>=0x4e00&&u<=0x9fff)||
    (u>=0xff01&&u<=0xff9f)||(u>=0x370&&u<=0x3ff)||u==0xb1||u==0xd7||u==0x2103;
}
inline bool utf8(const uint8_t *p,size_t n,uint16_t *out,size_t &count) {
  count=0;bool visible=false;
  for(size_t i=0;i<n;){
    uint32_t u=p[i++];
    if(u>=0xc2&&u<=0xdf){
      if(i>=n||(p[i]&0xc0)!=0x80)return false;
      u=((u&31)<<6)|(p[i++]&63);
    }else if(u>=0xe0&&u<=0xef){
      if(i+1>=n||(p[i]&0xc0)!=0x80||(p[i+1]&0xc0)!=0x80)return false;
      u=((u&15)<<12)|((p[i]&63)<<6)|(p[i+1]&63);i+=2;
      if(u<0x800||(u>=0xd800&&u<=0xdfff))return false;
    }else if(u>=0x80)return false; // reject supplementary characters / malformed UTF-8
    if(u=='\r'){if(i<n&&p[i]=='\n')i++;u='\n';}
    else if(u=='\t')u=' ';
    if(!allowed(u)||count>=MAX_CHARS)return false;
    out[count++]=(uint16_t)u;if(u!=' '&&u!='\n'&&u!=0x3000)visible=true;
  }
  return visible;
}
inline bool decode(const char *s,size_t n,uint16_t *out,size_t &count) {
  if(!n||n>MAX_B64||n%4)return false;
  uint8_t binary[900];size_t bytes=0;
  for(size_t i=0;i<n;i+=4){
    int a=b64(s[i]),b=b64(s[i+1]),c=b64(s[i+2]),d=b64(s[i+3]);
    if(a<0||b<0)return false;
    binary[bytes++]=(uint8_t)((a<<2)|(b>>4));
    if(c<0){
      if(s[i+2]!='='||s[i+3]!='='||i+4!=n||(b&15))return false;
    }else{
      binary[bytes++]=(uint8_t)((b<<4)|(c>>2));
      if(d<0){if(s[i+3]!='='||i+4!=n||(c&3))return false;}
      else binary[bytes++]=(uint8_t)((c<<6)|d);
    }
  }
  bool ok=utf8(binary,bytes,out,count); memset(binary,0,sizeof binary);return ok;
}
struct Assembly {
  uint32_t id=0;unsigned next=1,total=0;size_t len=0;bool automatic=false;char data[MAX_B64];
  void clear(){id=0;next=1;total=0;len=0;automatic=false;memset(data,0,sizeof data);}
  enum Result { BAD, MORE, READY };
  Result accept(const Frame &f,uint16_t *out,size_t &count) {
    // A fresh first packet replaces only an unfinished transfer.
    if(f.index==1){clear();id=f.id;total=f.total;automatic=f.automatic;}
    if(f.id!=id||f.total!=total||f.automatic!=automatic||f.index!=next||len+f.len>MAX_B64){clear();return BAD;}
    memcpy(data+len,f.chunk,f.len);len+=f.len;next++;
    if(f.index!=total)return MORE;
    if(!decode(data,len,out,count)){clear();return BAD;}
    // Retain id for READY status; discard sensitive raw bytes.
    memset(data,0,sizeof data);len=0;return READY;
  }
};
}
