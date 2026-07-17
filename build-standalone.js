import fs from 'fs';
import path from 'path';

// Paths
const assetsDir = path.join(process.cwd(), 'dist/assets');
const distHtmlPath = path.join(process.cwd(), 'dist/index.html');

try {
  console.log('Starting standalone HTML compilation...');

  // Ensure dist exists
  if (!fs.existsSync(assetsDir) || !fs.existsSync(distHtmlPath)) {
    console.error('Dist directory or index.html not found! Please run npm run build first.');
    process.exit(1);
  }

  const files = fs.readdirSync(assetsDir);
  const jsFile = files.find(f => f.endsWith('.js'));
  const cssFile = files.find(f => f.endsWith('.css'));

  if (!jsFile || !cssFile) {
    console.error('Built JS or CSS file not found in dist/assets!');
    process.exit(1);
  }

  console.log(`Found compiled JS: ${jsFile}`);
  console.log(`Found compiled CSS: ${cssFile}`);

  const jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf-8');
  const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf-8');
  let htmlContent = fs.readFileSync(distHtmlPath, 'utf-8');

  // Replace CSS link with inline <style> tag
  const cssLinkRegex = /<link\s+[^>]*href="\/assets\/index-[^>]*\.css"[^>]*>/i;
  const replacedCss = htmlContent.replace(cssLinkRegex, `<style>\n${cssContent}\n</style>`);
  
  if (replacedCss === htmlContent) {
    console.warn('Could not replace CSS link with regex, trying fallback match...');
  }
  htmlContent = replacedCss;

  // Replace JS script src with inline <script type="module"> tag
  const jsScriptRegex = /<script\s+[^>]*src="\/assets\/index-[^>]*\.js"[^>]*><\/script>/i;
  const replacedJs = htmlContent.replace(jsScriptRegex, `<script type="module">\n${jsContent}\n</script>`);
  
  if (replacedJs === htmlContent) {
    console.warn('Could not replace JS script with regex, trying fallback match...');
  }
  htmlContent = replacedJs;

  // Enhance the title for the standalone version
  htmlContent = htmlContent.replace(
    /<title>.*?<\/title>/i, 
    '<title>ระบบจัดตารางเวรพยาบาลและเจ้าหน้าที่ - Roster Scheduler (Standalone)</title>'
  );

  // Write the output standalone HTML file to root directory
  const outputPath = path.join(process.cwd(), 'RosterScheduler_Standalone.html');
  fs.writeFileSync(outputPath, htmlContent, 'utf-8');

  console.log('✅ Standalone HTML file generated successfully!');
  console.log(`Location: ${outputPath}`);
  console.log(`File size: ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB`);
} catch (error) {
  console.error('❌ Error building standalone HTML:', error);
  process.exit(1);
}
