const fs=require('fs'),es=require('esbuild'),z=require('zlib')
process.chdir(require('path').join(__dirname,'../preview'))
for(const [name,files] of Object.entries({'terminal.js':'market.js app.js','layout.css':'app.css studies.css controls.css workspace.css desk.css evolution.css business.css planner.css pricing.css proof.css','desk-price.js':'pricing-math.js proof.js pricing.js'})){
 const css=name.endsWith('css'),s=files.split(' ').map(f=>fs.readFileSync(f,'utf8')).join(css?'\n':'\n;\n')
 const r=es.transformSync(s,{target:'es2022',loader:css?'css':'js',minifySyntax:true,minifyWhitespace:true,charset:'utf8'})
 if(r.warnings.length)console.log(r.warnings.slice(0,1))
 fs.writeFileSync(name,r.code)
 console.log(name,Buffer.byteLength(r.code),z.gzipSync(r.code).length)
}
