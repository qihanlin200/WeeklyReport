import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pdfPages} from '../src/pdf-layout.js';
test('long PDF splits at legal dimensions and covers every pixel exactly once',()=>{for(const height of [4000,18095,18096,60000]){const pages=pdfPages(760,height,true);assert.equal(pages.reduce((sum,p)=>sum+p.pixels,0),height);pages.forEach((page,i)=>{assert(page.height<=5000);assert.equal(page.y,i?pages[i-1].y+pages[i-1].pixels:0)});assert.equal(pages.length===1,height<=18095)}});
test('A4 keeps fixed height and handles last partial page',()=>{const pages=pdfPages(760,3000,false);assert(pages.every(p=>p.height===297));assert.equal(pages.reduce((n,p)=>n+p.pixels,0),3000)});
