import {activeArtworkEdition} from './active-artwork-edition.mjs';
const artworkEdition=activeArtworkEdition();
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serveMedia} from '../cloudflare/media-worker.mjs';
const file={key:'abcdef',type:'application/pdf',bytes:6};
const handler=serveMedia({'/downloads/book.pdf':file});
function mock() {
  const calls=[];
  const env={MEDIA:{async get(key,options){calls.push(key);const bytes=new TextEncoder().encode('abcdef');const r=options?.range;return {size:6,body:r?bytes.slice(r.offset,r.offset+r.length):bytes};}},
    ASSETS:{fetch(request){return new Response(new URL(request.url).pathname);}}};
  const fetch=(path='/downloads/book.pdf',options)=>handler.fetch(new Request('https://preview.test'+path,options),env);
  return {calls,fetch};
}
test('a large download uses one read and supports browser byte ranges',async()=>{
  for(const [range,result,responseRange] of [['bytes=1-3','bcd','bytes 1-3/6'],['bytes=-2','ef','bytes 4-5/6'],['bytes=4-','ef','bytes 4-5/6']]){
    const m=mock();const r=await m.fetch(undefined,{headers:{range}});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),responseRange);assert.equal(await r.text(),result);assert.equal(m.calls.length,1);
  }
});
test('invalid ranges, HEAD, writes, conditional matches and unlisted keys do not read R2',async()=>{
  const m=mock();
  for(const [options,code] of [[{headers:{range:'bytes=10-12'}},416],[{headers:{range:'bytes=-0'}},416],[{method:'HEAD'},200],[{method:'POST'},405],[{headers:{'if-none-match':'W/"abcdef"'}},304]])assert.equal((await m.fetch(undefined,options)).status,code);
  assert.equal(await (await m.fetch('/')).text(),'/index.html');assert.equal(await (await m.fetch('/unknown')).text(),'/unknown');assert.equal(m.calls.length,0);
});
test('changed range validators get a full response with the original public content type',async()=>{
 const m=mock(),r=await m.fetch(undefined,{headers:{range:'bytes=1-2','if-range':'"earlier"'}});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(await r.text(),'abcdef');assert.equal(m.calls.length,1);
});

test('dated signed originals download by name on complete, partial and HEAD responses', async () => {
  const name = 'wide-port-credit-future-print.png';
  const path = '/gallery/edition-20261121/originals/' + name;
  const home = '/gallery/edition-20261121/originals/home-downtown-future-print.png';
  const key = 'c'.repeat(64);
  const print = {key, bytes: 6, type: 'image/png'};
  const handler = serveMedia({[path]: print, [home]: print});
  const env = {MEDIA: {get: async (_, {range} = {}) => ({
    size: 6,
    body: range ? 'abcdef'.slice(range.offset, range.offset + range.length) : 'abcdef'
  })}};
  const request = (path, options) => handler.fetch(new Request('https://preview.test' + path, options), env);
  for (const [options, status, body] of [[undefined, 200, 'abcdef'], [{method:'HEAD'}, 200, ''],
    [{headers:{Range:'bytes=2-4'}}, 206, 'cde']]) {
    const response = await request(path, options);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="' + name + '"');
    assert.equal(await response.text(), body);
  }
  assert.equal((await request('/media/sha256/' + key)).headers.get('Content-Disposition'), null);
  assert.equal((await request(home)).headers.get('Content-Disposition'), null);
});

test('the undated atlas follows the current edition while dated links retain their original bytes', async () => {
  const old = '/downloads/Future-Mississauga-Atlas.pdf';
  const latest = `/downloads/edition-${artworkEdition}/Mississauga-Atlas.pdf`;
  const handler = serveMedia({[old]:file}, latest);
  const env = {MEDIA:{get:async()=>({size:6,body:'abcdef'})}};
  const current = await handler.fetch(new Request('https://preview.test'+old), env);
  assert.equal(current.status, 307);
  assert.equal(current.headers.get('location'), 'https://preview.test'+latest);
  const archive = await handler.fetch(new Request('https://preview.test'+old+'?edition=c9f219e7094e834a'), env);
  assert.equal(archive.status, 200);
  assert.equal(await archive.text(), 'abcdef');
});

test('immutable links serve registered old bytes after the public filename changes', async () => {
  const oldKey = 'a'.repeat(64), newKey = 'b'.repeat(64), calls = [];
  const oldFile = {...file, key:oldKey};
  const currentFile = {...file, key:newKey};
  const worker = serveMedia({'/downloads/book.pdf':currentFile}, null, {[oldKey]:oldFile});
  const env = {
    ASSETS:{fetch:() => new Response(null,{status:404})},
    MEDIA:{get:async key => {calls.push(key);return {size:6,body:'abcdef'};}},
  };
  const get = path => worker.fetch(new Request('https://preview.test' + path),env);
  const archive = await get('/media/sha256/' + oldKey);
  assert.equal(await archive.text(),'abcdef');
  assert.match(archive.headers.get('Cache-Control'),/immutable/);
  assert.equal((await get('/downloads/book.pdf')).headers.get('etag'),'"'+newKey+'"');
  assert.equal((await get('/media/sha256/' + 'c'.repeat(64))).status,404);
  assert.deepEqual(calls,[oldKey,newKey]);
});
