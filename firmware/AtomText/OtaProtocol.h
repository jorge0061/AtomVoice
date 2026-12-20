#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
namespace ota1 {
constexpr unsigned MANIFEST_SIZE=52, MAX_SIGNATURE=80, MAX_DATA=400;
constexpr uint32_t FORMAT=1, MAX_IMAGE=0x1E0000, MIN_IMAGE=32768;
constexpr uint8_t BEGIN=1, DATA=2, END=3, ABORT=4, CONFIRM=5, ROLLBACK=6;
inline uint32_t le32(const uint8_t *p){return uint32_t(p[0])|(uint32_t(p[1])<<8)|(uint32_t(p[2])<<16)|(uint32_t(p[3])<<24);}
struct Manifest {uint32_t build,size;const uint8_t *digest,*signature;size_t signatureSize;};
inline bool manifest(const uint8_t *p,size_t n,uint32_t current,Manifest &m){
 if(n<MANIFEST_SIZE+2||memcmp(p,"ATOMC124",8)||le32(p+8)!=FORMAT)return false;
 m.build=le32(p+12);m.size=le32(p+16);m.digest=p+20;
 m.signatureSize=p[MANIFEST_SIZE]|(size_t(p[MANIFEST_SIZE+1])<<8);m.signature=p+MANIFEST_SIZE+2;
 return m.build>current&&m.size>=MIN_IMAGE&&m.size<=MAX_IMAGE&&m.signatureSize>=8&&m.signatureSize<=MAX_SIGNATURE&&n==MANIFEST_SIZE+2+m.signatureSize;
}
inline bool data(const uint8_t*p,size_t n,uint32_t written,uint32_t total){
 return n>5&&n<=5+MAX_DATA&&p[0]==DATA&&le32(p+1)==written&&written<=total&&n-5<=total-written;
}
}
