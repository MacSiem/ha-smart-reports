'use strict';
// 4.4.2 (V8): proof that a render keeps its markup byte for byte while its style
// sheets only lost rules that match no element (dead CSS). No rule is added,
// reordered or changed. Same method as Automation Analyzer 5.3.5. Rules inside
// @container / @media blocks are compared as their inner rules; the old markup
// is parsed as HTML (styles replaced by a comment) before selectors are matched.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');

function splitStyles(html){
 const parts=html.split(/<\/?style>/);
 assert.equal(parts.length%2,1,'balanced <style> blocks');
 return {markup:parts.filter((_,i)=>i%2===0).join('<!--style-->'),css:parts.filter((_,i)=>i%2===1).join('\n')};
}
function splitSelector(selector){
 const parts=[];let depth=0,current='';
 for(const ch of selector){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&depth===0){parts.push(current.trim());current='';}else current+=ch;}
 parts.push(current.trim());return parts.filter(Boolean);
}
// Each innermost rule with its enclosing at-rule prelude (so a rule moved out of
// an @container block counts as changed).
function cssRules(css){
 css=css.replace(/\/\*[\s\S]*?\*\//g,'');const out=[],stack=[];let start=0;
 for(let i=0;i<css.length;i++){
  const ch=css[i];
  if(ch==='{'){const head=css.slice(start,i).trim();const inner=css.indexOf('{',i+1),close=css.indexOf('}',i+1);
   if(head.startsWith('@')&&inner>=0&&inner<close){stack.push(head.replace(/\s+/g,' '));start=i+1;continue;}
   out.push({parts:splitSelector(head),at:stack.join(' '),body:css.slice(i+1,close).replace(/\s+/g,' ').trim()});i=close;start=i+1;continue;}
  if(ch==='}'){stack.pop();start=i+1;}
 }
 return out;
}
// Conservative: host conditions and pseudo-classes are dropped, so a selector
// counts as used when any element could match it in some state.
function plainSelector(selector){
 return selector.replace(/:host\([^)]*\)/g,' ').replace(/:host/g,' ').replace(/::?[a-z-]+(\((?:[^()]|\([^()]*\))*\))?/gi,'').replace(/\s*>\s*$/,'').trim();
}
function selectorMatches(root,selector){
 const plain=plainSelector(selector);
 if(!plain||/^(from|to|[\d.]+%)$/.test(plain))return false;
 return root.querySelectorAll(plain).length>0;
}
function assertOnlyUnusedCssRemoved(beforeHtml,afterHtml,label){
 const a=splitStyles(beforeHtml),b=splitStyles(afterHtml);
 assert.equal(b.markup,a.markup,`${label}: markup unchanged`);
 const oldRules=cssRules(a.css),newRules=cssRules(b.css);
 const dom=new JSDOM(`<!doctype html><body>${a.markup}</body>`);
 const used=part=>selectorMatches(dom.window.document,part);
 const removed=[];let cursor=0;
 try{
  for(const rule of newRules){
   const index=oldRules.findIndex((old,i)=>i>=cursor&&old.at===rule.at&&old.body===rule.body&&rule.parts.every(p=>old.parts.includes(p)));
   assert.ok(index>=0,`${label}: unchanged rule order and content: ${rule.parts.join(', ')}`);
   for(const old of oldRules.slice(cursor,index))for(const part of old.parts){assert.equal(used(part),false,`${label}: removed rule is used: ${part}`);removed.push({at:old.at,selector:part});}
   for(const part of oldRules[index].parts.filter(p=>!rule.parts.includes(p))){assert.equal(used(part),false,`${label}: removed selector is used: ${part}`);removed.push({at:oldRules[index].at,selector:part});}
   cursor=index+1;
  }
  for(const old of oldRules.slice(cursor))for(const part of old.parts){assert.equal(used(part),false,`${label}: removed rule is used: ${part}`);removed.push({at:old.at,selector:part});}
 }finally{dom.window.close();}
 return {removedBytes:a.css.length-b.css.length,removed};
}
module.exports={splitStyles,splitSelector,cssRules,plainSelector,selectorMatches,assertOnlyUnusedCssRemoved};
