#include "../AtomText/PairingGate.h"
#include <cassert>
#include <cstring>
#include <cstdio>
int main(){
 using namespace atpair;
 Gate g;
 assert(!g.open(0));assert(!g.begin(false,0));assert(!g.security(0));assert(!g.authenticated(true,0));
 assert(g.begin(true,1));assert(g.security(1));assert(g.authenticated(true,1));assert(!g.authenticated(false,1));
 assert(!g.newPairing(1));assert(!g.authenticated(true,1)); // known peer cannot replace its bond
 g.start(100);
 assert(g.open(100));assert(g.begin(false,101));assert(g.security(101));assert(g.newPairing(102));
 assert(!g.authenticated(false,103));assert(g.authenticated(true,103));g.accept();assert(g.authenticated(true,104));
 assert(!g.begin(false,104));assert(g.begin(true,104));assert(g.authenticated(true,104));
 g.start(200);assert(g.begin(false,201));assert(g.newPairing(202));assert(!g.authenticated(true,60200));
 assert(!g.open(60200));g.close();
 g.start(UINT32_MAX-50);assert(g.open(15));assert(!g.open(60000)); // millis rollover
 char uid[13],name[9];identity(0x0123456789ABULL,uid,name);
 assert(!strcmp(uid,"0123456789AB"));assert(!strcmp(name,"AV6789AB"));
 char uid2[13],name2[9];identity(0xF123456789ABULL,uid2,name2);
 assert(strcmp(uid,uid2)&&!strcmp(name,name2)); // suffix collisions never authorise same physical identity
 identityFromEspMac(0xAB8967452301ULL,uid,name);assert(!strcmp(uid,"0123456789AB")&&!strcmp(name,"AV6789AB"));
 puts("Pairing policy: closed boot, physical window, previous bond, forbidden fresh pairing, expiry, rollover, and stable device name passed.");
}
