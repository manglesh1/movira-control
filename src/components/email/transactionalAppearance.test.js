import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAppearanceColors,updateAppearance} from './transactionalAppearance.js';
test('palette follows resolved white-label branding and ignores the retired template toggle',()=>{
 assert.equal(resolveAppearanceColors({},{}).emailBrandPrimaryColor,'#7220E6');
 const brand={primaryColor:'#123456',secondaryColor:'#FEDCBA'};
 assert.equal(resolveAppearanceColors({},brand).emailBrandPrimaryColor,'#123456');
 assert.equal(resolveAppearanceColors({useLocationColors:true},brand).emailBrandPrimaryColor,'#123456');
 assert.equal(resolveAppearanceColors({useLocationColors:true,swapColors:true},brand).emailBrandPrimaryColor,'#FEDCBA');
 assert.equal(resolveAppearanceColors({useLocationColors:false},brand).emailBrandPrimaryColor,'#123456');
 assert.equal(resolveAppearanceColors({useLocationColors:false,swapColors:true},brand).emailBrandPrimaryColor,'#FEDCBA');
});
test('appearance options preserve other saved settings',()=>{
 const design={settings:{contentWidth:600,transactionalAppearance:{useLocationColors:false}},sections:[]};
 const next=updateAppearance(design,{swapColors:true});
 assert.equal(next.settings.contentWidth,600);assert.equal(next.settings.transactionalAppearance.useLocationColors,false);assert.equal(next.settings.transactionalAppearance.swapColors,true);assert.equal(design.settings.transactionalAppearance.swapColors,undefined);
});
