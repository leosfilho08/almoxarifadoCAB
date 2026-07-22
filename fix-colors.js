const fs = require('fs');
const path = require('path');

const dir = 'pages';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx'));

for (const file of files) {
  if (file === 'PublicLabelView.tsx') continue;
  
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;
  
  if (content.includes('bg-white')) {
    // Only replace bg-white that is not followed by a slash (like bg-white/10)
    content = content.replace(/bg-white(?!\/)/g, 'bg-apple-surface');
    modified = true;
  }
  
  // Also fix text-gray-900 or text-slate-800 to text-apple-text outside of printable areas
  if (file !== 'Orders.tsx') {
      if (content.includes('text-gray-900')) {
          content = content.replace(/text-gray-900/g, 'text-apple-text');
          modified = true;
      }
      if (content.includes('text-gray-800')) {
          content = content.replace(/text-gray-800/g, 'text-apple-text');
          modified = true;
      }
      if (content.includes('text-gray-700')) {
          content = content.replace(/text-gray-700/g, 'text-apple-secondary');
          modified = true;
      }
      if (content.includes('text-gray-600')) {
          content = content.replace(/text-gray-600/g, 'text-apple-secondary');
          modified = true;
      }
      if (content.includes('text-gray-500')) {
          content = content.replace(/text-gray-500/g, 'text-apple-tertiary');
          modified = true;
      }
      if (content.includes('text-slate-')) {
          content = content.replace(/text-slate-900/g, 'text-apple-text');
          content = content.replace(/text-slate-800/g, 'text-apple-text');
          content = content.replace(/text-slate-700/g, 'text-apple-secondary');
          content = content.replace(/text-slate-600/g, 'text-apple-secondary');
          content = content.replace(/text-slate-500/g, 'text-apple-tertiary');
          modified = true;
      }
      if (content.includes('bg-slate-50')) {
          content = content.replace(/bg-slate-50(?!\/)/g, 'bg-apple-bg');
          modified = true;
      }
      if (content.includes('bg-gray-50')) {
          content = content.replace(/bg-gray-50(?!\/)/g, 'bg-apple-bg');
          modified = true;
      }
  }

  if (modified) {
    fs.writeFileSync(filePath, content);
    console.log(`Updated ${file}`);
  }
}
