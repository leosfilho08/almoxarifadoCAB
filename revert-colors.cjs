const fs = require('fs');
const path = require('path');

const dir = 'pages';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx'));

for (const file of files) {
  if (file === 'PublicLabelView.tsx') continue;
  
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;
  
  if (content.includes('bg-apple-surface')) {
    content = content.replace(/bg-apple-surface/g, 'bg-white');
    modified = true;
  }
  
  if (file !== 'Orders.tsx') {
      if (content.includes('text-apple-text')) {
          content = content.replace(/text-apple-text/g, 'text-gray-900');
          modified = true;
      }
      if (content.includes('text-apple-secondary')) {
          content = content.replace(/text-apple-secondary/g, 'text-gray-600');
          modified = true;
      }
      if (content.includes('text-apple-tertiary')) {
          content = content.replace(/text-apple-tertiary/g, 'text-gray-500');
          modified = true;
      }
      if (content.includes('bg-apple-bg')) {
          content = content.replace(/bg-apple-bg(?!\/)/g, 'bg-gray-50');
          modified = true;
      }
  }

  if (modified) {
    fs.writeFileSync(filePath, content);
    console.log(`Reverted colors in ${file}`);
  }
}
