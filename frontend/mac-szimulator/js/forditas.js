/**
 * forditas.js — angol módban helyben lefordítja a katalógusokat, így a kattintásra beillesztett
 * példák és sablonok is angolok. A katalógusok után, az app.js előtt töltendő be.
 */
(function (global) {
  'use strict';

  const { MacSim, I18N } = global;
  if (!I18N || I18N.currentLang() !== 'en') return;

  const KIHAGY = new Set(['id', 'simType', 'flag', 'takesValue']);
  (function bejar(o) {
    for (const k of Object.keys(o)) {
      if (KIHAGY.has(k)) continue;
      if (typeof o[k] === 'string') o[k] = I18N.tr(o[k]);
      else if (o[k] && typeof o[k] === 'object') bejar(o[k]);
    }
  })([MacSim.COMMANDS, MacSim.AGY_TOPICS, MacSim.CLAUDE_TOPICS]);
})(window);
