'use client';

import { createContext, use, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './Lightbox.module.css';

interface LightboxImage {
	src: string;
	alt: string;
	/** 逆位的牌放大時也要轉 180 度 */
	reversed: boolean;
}

const OpenLightbox = createContext<(image: LightboxImage) => void>(() => {});

/**
 * 點卡面放大檢視。整個 app 只掛一個，任何卡面圖都用 useLightbox() 打開。
 * 用原生的 <dialog> ＋ showModal()：焦點鎖在燈箱裡（Tab 不會跑到後面的頁面）、Esc 關閉、
 * 關掉後焦點回到剛剛點的那張牌，這些都是瀏覽器內建的，不用自己寫。
 */
export function LightboxProvider({ children }: { children: ReactNode }) {
	const [image, setImage] = useState<LightboxImage | null>(null);
	const dialogRef = useRef<HTMLDialogElement>(null);

	// 畫出來之前就打開：不然會先閃一格還沒進最上層的樣子
	useLayoutEffect(() => {
		const dialog = dialogRef.current;
		if (image && dialog && !dialog.open) dialog.showModal();
	}, [image]);

	// 一律走 dialog.close()（Esc 也是）：瀏覽器在這一步把焦點還回去，再由 onClose 把它從畫面拿掉
	const close = () => dialogRef.current?.close();

	return (
		<OpenLightbox value={setImage}>
			{children}
			{image && (
				<dialog ref={dialogRef} className={styles.overlay} aria-label="放大檢視塔羅牌" onClose={() => setImage(null)}>
					{/* 關閉鈕排第一個：showModal() 會把焦點放在第一個能聚焦的元素上 */}
					<button type="button" className={styles.close} aria-label="關閉" onClick={close}>
						✕
					</button>
					{/* 背景是一顆全幅按鈕：點任何地方都關閉。鍵盤與螢幕報讀用上面那顆就好，這顆不進 Tab 順序 */}
					<button type="button" className={styles.backdrop} tabIndex={-1} aria-hidden onClick={close} />
					<figure className={styles.content}>
						<img src={image.src} alt={image.alt} className={image.reversed ? styles.reversed : undefined} />
						<figcaption className={styles.caption}>
							{image.alt}
							{image.reversed ? '（逆位）' : ''}
						</figcaption>
					</figure>
				</dialog>
			)}
		</OpenLightbox>
	);
}

export function useLightbox() {
	return use(OpenLightbox);
}
