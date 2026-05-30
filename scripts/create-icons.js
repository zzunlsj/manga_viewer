/**
 * PNG → ICO/ICNS 변환 스크립트
 * 사용법: node scripts/create-icons.js
 */
const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const SRC  = path.join(__dirname, '..', 'resources', 'icon.png')
const DEST = path.join(__dirname, '..', 'resources')

if (!fs.existsSync(SRC)) {
  console.error('❌ resources/icon.png 파일이 없습니다.')
  process.exit(1)
}

console.log('🎨 아이콘 변환 시작...')

try {
  // electron-icon-builder 사용
  execSync(`npx electron-icon-builder --input="${SRC}" --output="${DEST}" --flatten`, { stdio: 'inherit' })

  // 생성된 파일 확인
  const files = fs.readdirSync(DEST)
  console.log('\n✅ 생성된 파일:')
  files.forEach(f => console.log('  ', f))
} catch (e) {
  console.error('❌ 변환 실패:', e.message)
  console.log('\n수동으로 변환하려면:')
  console.log('  npm install -g electron-icon-builder')
  console.log('  electron-icon-builder --input=resources/icon.png --output=resources --flatten')
}
