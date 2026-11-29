import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLink } from '../src/services/links.js';
test('reconoce dominios compatibles',()=>{assert.equal(validateLink('https://youtu.be/abc').platform,'youtube');assert.equal(validateLink('https://www.instagram.com/p/x').platform,'instagram')});
test('rechaza host local e IP',()=>{assert.equal(validateLink('http://localhost/admin').ok,false);assert.equal(validateLink('http://127.0.0.1/').ok,false)});
test('rechaza protocolo y sitios ajenos',()=>{assert.equal(validateLink('file:///etc/passwd').ok,false);assert.equal(validateLink('https://example.com/video').ok,false)});
