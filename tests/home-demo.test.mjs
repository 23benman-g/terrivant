import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const home = readFileSync('public/index.html', 'utf8');
const asset = name => readFileSync('public/assets/' + name);

test('the homepage offers an on-demand inline demo, a direct link and English captions', () => {
  const video = home.match(/<video\b[^>]*>/)[0];
  assert.match(video, /\bplaysinline\b/);
  assert.match(video, /\bcontrols\b/);
  assert.match(video, /preload="none"/);
  assert.doesNotMatch(video, /\b(?:src|autoplay)\b/);
  assert.match(home, /id="watch-demo"[^>]*href="\/assets\/terrivant-demo\.mp4"/);
  assert.match(home, /<track [^>]*kind="captions"[^>]*srclang="en"[^>]*terrivant-demo\.vtt/);
  assert.match(asset('terrivant-demo.vtt').toString(), /^WEBVTT[\s\S]+-->/);
  assert.equal(asset('terrivant-demo.webp').toString('ascii', 8, 12), 'WEBP');
  const film = asset('terrivant-demo.mp4');
  assert.equal(film.toString('ascii', 4, 8), 'ftyp');
  assert.ok(film.indexOf('moov') > 0 && film.indexOf('moov') < film.indexOf('mdat'), 'MP4 metadata precedes video for fast start');
});

test('the homepage links to the downloadable Terrivant logo PDF', () => {
  assert.match(home, /href="\/assets\/Terrivant-Logo\.pdf" download/);
  assert.equal(asset('Terrivant-Logo.pdf').toString('ascii', 0, 5), '%PDF-');
});
