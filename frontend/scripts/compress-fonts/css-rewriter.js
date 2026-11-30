import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT_DIR, readFilesRecursively } from "./utils.js";
import { getFontConfigs } from "./config-parser.js";

function getFileHash(filePath) {
	if (!fs.existsSync(filePath)) return "";
	const fileBuffer = fs.readFileSync(filePath);
	const hashSum = crypto.createHash("md5");
	hashSum.update(fileBuffer);
	return hashSum.digest("hex").substring(0, 8);
}

function getTtfPattern(fontFile) {
	const fontUrl = `/assets/font/${fontFile}`;
	const escapedUrl = fontUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(
		`url\\(["']?${escapedUrl}["']?\\)\\s*format\\(["']truetype["']\\)`,
		"g",
	);
}

/**
 * 更新 dist 中的 CSS，将 ttf 引用替换为 woff2
 */
export async function updateCssFontReferences() {
	try {
		const fonts = getFontConfigs();
		const distDir = path.join(ROOT_DIR, "dist/");
		const distFontDir = path.join(distDir, "assets/font");
		const publicFontDir = path.join(ROOT_DIR, "public/assets/font");

		const cssFiles = readFilesRecursively(distDir).filter((f) =>
			f.endsWith(".css"),
		);

		if (cssFiles.length === 0) {
			console.log("⚠ No CSS files found in dist");
			return;
		}

		// 处理配置中的字体
		for (const fontConfig of fonts) {
			for (const fontFile of fontConfig.files) {
				const ext = path.extname(fontFile);
				const basePath = fontFile.slice(0, fontFile.length - ext.length);
				const ttfFile = `${basePath}.ttf`;
				const woff2File = `${basePath}.woff2`;

				const distWoff2 = path.join(distFontDir, woff2File);
				const publicWoff2 = path.join(publicFontDir, woff2File);
				const hasWoff2 =
					fs.existsSync(distWoff2) || fs.existsSync(publicWoff2);

				if (!hasWoff2) {
					console.log(
						`⚠ No woff2 found for ${basePath}, keeping ttf reference`,
					);
					continue;
				}

				for (const cssFile of cssFiles) {
					let cssContent = fs.readFileSync(cssFile, "utf-8");
					const originalContent = cssContent;

					const ttfPattern = getTtfPattern(ttfFile);

					const woff2Hash = getFileHash(distWoff2) || getFileHash(publicWoff2);
					const hashQuery = woff2Hash ? `?v=${woff2Hash}` : "";

					if (fontConfig.enableCompress) {
						cssContent = cssContent.replace(
							ttfPattern,
							`url("/assets/font/${woff2File}${hashQuery}") format("woff2")`,
						);
					} else if (fs.existsSync(publicWoff2)) {
						const distTtf = path.join(distFontDir, ttfFile);
						const publicTtf = path.join(publicFontDir, ttfFile);
						const ttfHash = getFileHash(distTtf) || getFileHash(publicTtf);
						const ttfHashQuery = ttfHash ? `?v=${ttfHash}` : "";

						cssContent = cssContent.replace(
							ttfPattern,
							`url("/assets/font/${woff2File}${hashQuery}") format("woff2"), url("/assets/font/${baseName}.ttf${ttfHashQuery}") format("truetype")`,
						);
					}

					if (cssContent !== originalContent) {
						fs.writeFileSync(cssFile, cssContent);
						console.log(
							`✓ Updated CSS: ${cssFile} (${basePath})`,
						);
					}
				}
			}
		}

		// 处理未在 config 中配置但用户直接放在 font 目录的 woff2
		if (!fs.existsSync(publicFontDir)) return;
		const publicFiles = readFilesRecursively(publicFontDir).map((file) =>
			path.relative(publicFontDir, file).split(path.sep).join("/"),
		);

		for (const file of publicFiles) {
			if (!file.endsWith(".woff2")) continue;
			const basePath = file.slice(0, -".woff2".length);
			const ttfFile = `${basePath}.ttf`;

			// 检查是否已在配置中处理过
			const isConfigured = fonts.some((fc) =>
				fc.files.some(
					(f) => f.slice(0, f.length - path.extname(f).length) === basePath,
				),
			);
			if (isConfigured) continue;

			for (const cssFile of cssFiles) {
				let cssContent = fs.readFileSync(cssFile, "utf-8");
				const ttfPattern = getTtfPattern(ttfFile);

				if (cssContent.match(ttfPattern)) {
					const distWoff2 = path.join(distFontDir, file);
					const publicWoff2 = path.join(publicFontDir, file);
					const woff2Hash = getFileHash(distWoff2) || getFileHash(publicWoff2);
					const hashQuery = woff2Hash ? `?v=${woff2Hash}` : "";

					const distTtf = path.join(distFontDir, ttfFile);
					const publicTtf = path.join(publicFontDir, ttfFile);
					const ttfHash = getFileHash(distTtf) || getFileHash(publicTtf);
					const ttfHashQuery = ttfHash ? `?v=${ttfHash}` : "";

					cssContent = cssContent.replace(
						ttfPattern,
						`url("/assets/font/${file}${hashQuery}") format("woff2"), url("/assets/font/${ttfFile}${ttfHashQuery}") format("truetype")`,
					);
					fs.writeFileSync(cssFile, cssContent);
					console.log(
						`✓ Updated CSS: ${cssFile} (${basePath} - woff2 fallback)`,
					);
				}
			}
		}
	} catch (error) {
		console.error("⚠ CSS font reference update failed:", error.message);
	}
}
