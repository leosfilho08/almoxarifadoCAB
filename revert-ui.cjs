const fs = require('fs');
const path = require('path');

const uiDir = path.join('components', 'ui');
const files = ['Card.tsx', 'Modal.tsx', 'Select.tsx', 'Input.tsx', 'Pagination.tsx'];

for (const file of files) {
    const filePath = path.join(uiDir, file);
    let content = fs.readFileSync(filePath, 'utf8');
    content = content.replace(/bg-apple-surface/g, 'bg-white');
    fs.writeFileSync(filePath, content);
    console.log(`Reverted ${file}`);
}

const btnPath = path.join(uiDir, 'Button.tsx');
let btnContent = fs.readFileSync(btnPath, 'utf8');
btnContent = btnContent.replace(/bg-apple-surface hover:bg-apple-separator focus:ring-apple-separator text-apple-text border border-apple-separator shadow-sm/g, 'bg-apple-bg hover:bg-gray-200/80 focus:ring-gray-300 text-apple-text');
fs.writeFileSync(btnPath, btnContent);
console.log('Reverted Button.tsx');

