import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadModule} from './support/load-module.ts';
const {WidgetAnswerDecoder,escapeWidgetText,widgetLink,widgetFailureMessage}=loadModule<typeof import('../clients/widget/src/presentation')>('clients/widget/src/presentation.ts');
test('visitor answers survive every byte boundary, UTF-8 split, multiple frames and final unterminated frame',()=>{
 const parts=['品牌政策：','Unused items can be returned',' within 30 days. 😀'];
 const bytes=new TextEncoder().encode(parts.map(p=>'0:'+JSON.stringify(p)).join('\n'));
 for(let boundary=1;boundary<bytes.length;boundary++){
  const decoder=new WidgetAnswerDecoder();assert.equal(decoder.push(bytes.slice(0,boundary))+decoder.push(bytes.slice(boundary))+decoder.finish(),parts.join(''));
 }
 const everyByte=new WidgetAnswerDecoder();let result='';for(const byte of bytes)result+=everyByte.push(Uint8Array.of(byte));result+=everyByte.finish();assert.equal(result,parts.join(''));
 assert.throws(()=>new WidgetAnswerDecoder().push(new TextEncoder().encode('0:invalid\n')));
 assert.throws(()=>new WidgetAnswerDecoder().push(new Uint8Array(1024*1024+1)));
});
test('brand labels remain text and unsafe quick link schemes or credentials are rejected',()=>{
 assert.equal(escapeWidgetText('<img src=x onerror="alert(1)"> & returns'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; returns');
 for(const url of ['javascript:alert(1)','data:text/html,unsafe','https://user:secret@example.com/','//example.com','http://example.com/'])assert.equal(widgetLink(url),null);
 assert.equal(widgetLink('https://brand.example/returns?market=de'),'https://brand.example/returns?market=de');
});

test('visitor errors explain throttling and oversized messages without exposing provider diagnostics',()=>{assert.match(widgetFailureMessage(429),/hourly message limit/);assert.match(widgetFailureMessage(413),/2,000/);assert.match(widgetFailureMessage(503),/human replies/);});
