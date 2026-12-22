// Generate a self-contained local page with each illustration and screenshot stored only once.
import {readFileSync,writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name),'utf8');
const inline = name => {
  const type = name.endsWith('.svg') ? 'svg+xml' : name.split('.').pop();
  return 'data:image/'+type+';base64,'+readFileSync(file(name)).toString('base64');
};
let html = read('index.html')
  .replace(/brand\/(?:horizontal|favicon)\.svg/g, inline)
  .replace('<link rel="stylesheet" href="page.css">', () => '<style>'+read('page.css')+'</style>')
  .replace('<script src="page.js"></script>', () => '<script>'+read('page.js')+'</script>');
html = html.replace('<img src="1.png" alt="烟雨江南的表格与代码示例">','<img alt="烟雨江南的表格与代码示例">')
  .replace('const viewer =', 'samples[0].src = source[1];\nconst viewer =')
  .replace(/\b([0-4]\.png|(?:book|spring|mist)\.webp)\b/g, inline);
writeFileSync(file('../Codex-Reader.html'),html);
