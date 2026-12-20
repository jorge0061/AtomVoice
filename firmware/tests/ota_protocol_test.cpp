#include <cassert>
#include <vector>
#include <cstdio>
#include "../AtomText/OtaProtocol.h"
using namespace ota1;
static void le(std::vector<uint8_t>&v,size_t at,uint32_t n){for(int i=0;i<4;i++)v[at+i]=n>>(8*i);}
int main(){
 std::vector<uint8_t> m(MANIFEST_SIZE+2+70);
 memcpy(m.data(),"ATOMC124",8);le(m,8,1);le(m,12,1002);le(m,16,1000000);m[52]=70;
 Manifest parsed{};assert(manifest(m.data(),m.size(),1001,parsed));assert(parsed.build==1002&&parsed.size==1000000&&parsed.signatureSize==70);
 assert(!manifest(m.data(),m.size(),1002,parsed));assert(!manifest(m.data(),m.size()-1,1001,parsed));
 m[0]=0;assert(!manifest(m.data(),m.size(),1001,parsed));m[0]='A';
 le(m,16,MAX_IMAGE+1);assert(!manifest(m.data(),m.size(),1001,parsed));le(m,16,1000000);
 le(m,8,2);assert(!manifest(m.data(),m.size(),1001,parsed));le(m,8,1);
 m[52]=0;assert(!manifest(m.data(),m.size(),1001,parsed));m[52]=70;
 std::vector<uint8_t> d(185);d[0]=DATA;le(d,1,180);
 assert(data(d.data(),d.size(),180,360));assert(!data(d.data(),d.size(),0,360));assert(!data(d.data(),d.size(),180,359));
 d[0]=END;assert(!data(d.data(),d.size(),180,360));
 puts("OTA manifest: model, format, version, sizes, truncation, offset and bounds passed.");
}
