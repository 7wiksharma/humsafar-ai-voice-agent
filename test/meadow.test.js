import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {tryPage} from '../src/try.js';

test('meadow is available to both pages alongside all night scenes',async()=>{
  const site=name=>readFile(new URL('../public/site/'+name, import.meta.url));
  assert.equal((await site('meadow.webp')).toString('ascii',8,12),'WEBP');
  for(const file of ['journey.css','studio.css']){
    const css=String(await site(file));
    assert.ok(css.includes('/meadow.webp'));
    assert.ok(css.includes('prefers-reduced-motion'));
  }
  const studio=String(await site('studio.js'));
  for(const name of ['meadow','platform','summit','falls'])
    assert.ok(studio.includes('data-bg="'+name+'"'));
  assert.match(tryPage(null),/id="voiceOnly"/);
});
