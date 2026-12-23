// Node rendering checks complement the separate browser viewport suite.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {createElement}=require('react');
const {renderToString}=require('react-dom/server');
const {MemoryRouter}=require('react-router-dom');
const apps = {
  customer: ['/account/services', ['payments','wallet','receipts','refunds','schedule','group','tracking','location','rewards','notifications','support-chat','security','diet']],
  partner: ['/tools', ['verification','service-area','inventory','customizations','handover','banking','reports','campaigns','staff-access','alerts']],
  rider: ['/tools', ['navigation','proof','communication','cash','payout','performance','documents','safety','alerts']],
  admin: ['/tools', ['dispatch','zones','pricing','payments','refunds','settlements','campaigns','content','notifications','loyalty','recommendations','verification','risk','roles','reports','request-review','audit','forecast','support-automation','languages','integrations']],
};
const temp=await mkdtemp(resolve('.feature-render-'));
try{
  for(const mode of ['demo','connected']){
    let count=0;
    for(const [role,[base,modules]] of Object.entries(apps)){
      const outfile=join(temp,role+'-'+mode+'.cjs');
      // Use the same React and Router instances as the render harness.
      await build({entryPoints:[resolve('apps',role,'src','App.tsx')],outfile,bundle:true,platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom','react-router-dom'],define:{'import.meta.env':JSON.stringify({VITE_USE_MOCKS:String(mode==='demo'),BASE_URL:'/'})},logLevel:'silent'});
      const App=require(outfile).default;
      function render(path){return renderToString(createElement(MemoryRouter,{initialEntries:[path]},createElement(App)));}
      const home=render(base);
      assert.equal((home.match(/class="sc-feature-tile"/g)||[]).length,modules.length,role+' hub');count++;
      for(const module of modules){
        const path=base+'/'+module,html=render(path);
        assert.ok(html.includes('class="sc-feature-heading"'),path);
        assert.ok(html.includes('class="sc-feature-back"'),path);
        assert.ok(!html.includes('Feature not found'),path);
        assert.ok(html.includes('sc-feature-panel')||html.includes('sc-feature-notice'),path);
        count++;
      }
      assert.ok(render(base+'/not-a-module').includes('Feature not found'),role+' unknown route');count++;
      console.log(mode,role,modules.length+' new detail routes + index + 404');
    }
    console.log(mode+': '+count+' route render checks passed');
  }
}finally{await rm(temp,{recursive:true,force:true});}
