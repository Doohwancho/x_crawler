import dotenv from "dotenv";
import { WebCrawler } from "./crawler.js";
import path from "path";

// 환경 변수 로드
dotenv.config();

// CLI 인자에서 이미지 파일 경로 가져오기
const imagePath = process.argv[2];

if (!imagePath) {
  console.error("❌ 사용법: node src/ocr.js <이미지파일경로>");
  console.error("예시: node src/ocr.js data/screenshot.png");
  process.exit(1);
}

// 절대 경로로 변환
const absolutePath = path.isAbsolute(imagePath)
  ? imagePath
  : path.join(process.cwd(), imagePath);

async function main() {
  const crawler = new WebCrawler();

  try {
    console.log(`📄 이미지 파일: ${absolutePath}`);
    const result = await crawler.extractTextFromExistingImage(absolutePath);
    console.log("\n📝 추출된 텍스트:");
    console.log("─".repeat(50));
    console.log(result.text);
    console.log("─".repeat(50));
    console.log(`\n💾 텍스트 파일 저장: ${result.textFilepath}`);
  } catch (error) {
    console.error("❌ 오류:", error.message);
    process.exit(1);
  }
}

main();
