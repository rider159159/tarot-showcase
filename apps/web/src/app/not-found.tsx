import Link from 'next/link';

export default function NotFound() {
	return (
		<main className="page" style={{ textAlign: 'center' }}>
			<h1 className="page-title">找不到這一頁</h1>
			<Link href="/" className="pill">
				回首頁
			</Link>
		</main>
	);
}
