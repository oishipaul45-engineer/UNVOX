import {defineConfig, type Plugin} from 'vite'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import react from '@vitejs/plugin-react'

// Tesseract resolves language packs by exact filename relative to langPath.
const resolve = createRequire(import.meta.url).resolve
const assets = new Map(['eng','ben','hin'].map(code=>[
  'ocr/'+code+'.traineddata.gz',
  resolve('@tesseract.js-data/'+code+'/4.0.0_best_int/'+code+'.traineddata.gz')
]))
const packs:Plugin = {
  name:'unvox-local-ocr',
  configureServer(server){
    server.middlewares.use((req,res,next)=>{
      const path=assets.get(req.url?.slice(1) || '')
      if(!path)return next()
      res.setHeader('Content-Type','application/gzip')
      res.end(readFileSync(path))
    })
  },
  generateBundle(){
    for(const [fileName,path] of assets)this.emitFile({type:'asset',fileName,source:readFileSync(path)})
  }
}
const proxy={'/api':'http://127.0.0.1:8000'}
export default defineConfig({plugins:[react(),packs],preview:{proxy},server:{port:5173,strictPort:true,proxy}})
