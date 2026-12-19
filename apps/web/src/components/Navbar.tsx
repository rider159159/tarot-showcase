'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { loginHref } from '@/lib/return-to';
import { useMe, useVisitor } from '@/lib/session';
import styles from './Navbar.module.css';

// 舊站還有「個人頁面」，那頁的統計是第二版的事（票 15），第一版先不放
const links = [
	{ href: '/', label: '抽牌' },
	{ href: '/cards', label: '牌義' },
	{ href: '/history', label: '歷史紀錄' },
	{ href: '/threads', label: '問題串' }
];

// 訪客（抽牌流程規劃（未公開）「訪客」）：只有抽牌跟牌義，歷史紀錄、問題串要登入
const guestLinks = links.filter((link) => link.href === '/' || link.href === '/cards');

// 底下還有子頁的（/cards/<id>、/threads/<id>）：在子頁時這個連結也亮著
const sections = new Set(['/cards', '/threads']);

function NavLinks({ items }: { items: readonly { href: string; label: string }[] }) {
	const pathname = usePathname();
	return (
		<ul className={styles.links}>
			{items.map((link) => {
				const active = sections.has(link.href) ? pathname.startsWith(link.href) : pathname === link.href;
				return (
					<li key={link.href}>
						{/* aria-current：螢幕報讀會念出「目前頁面」，不只靠顏色 */}
						<Link href={link.href} className={active ? styles.active : undefined} aria-current={active ? 'page' : undefined}>
							{link.label}
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

export function Navbar() {
	const router = useRouter();
	const me = useMe();
	const [signingOut, setSigningOut] = useState(false);

	async function signOut() {
		setSigningOut(true);
		try {
			await authClient.signOut();
			router.replace('/login');
		} catch {
			setSigningOut(false); // 連不上就讓按鈕回來，可以再按一次
		}
	}

	return (
		<nav className={styles.nav}>
			<div className={styles.inner}>
				<NavLinks items={links} />
				<div className={styles.user}>
					<span className={styles.name} title={me.displayName}>
						{me.displayName}
					</span>
					<button type="button" className={`pill ${styles.logout}`} onClick={signOut} disabled={signingOut}>
						登出
					</button>
				</div>
			</div>
		</nav>
	);
}

/** 訪客（沒登入）的頁首：「抽牌」「牌義」跟「登入」，登入完回到現在這一頁。 */
export function GuestNavbar() {
	const pathname = usePathname();

	return (
		<nav className={styles.nav}>
			<div className={styles.inner}>
				<NavLinks items={guestLinks} />
				<div className={styles.user}>
					<Link href={loginHref(pathname)} className={`pill ${styles.login}`}>
						登入
					</Link>
				</div>
			</div>
		</nav>
	);
}

/**
 * 不用登入也能用的頁面（app/(open)/）的頁首：登入了就是平常的導覽列，訪客是 GuestNavbar。
 * 還沒問到之前先留一條一樣高的空白，問到了版面不會跳。要放在 OptionalSession 裡面。
 */
export function OptionalSessionNavbar() {
	const me = useVisitor();
	if (me === undefined) {
		return (
			<div className={styles.nav}>
				<div className={styles.inner} />
			</div>
		);
	}
	return me === null ? <GuestNavbar /> : <Navbar />;
}
