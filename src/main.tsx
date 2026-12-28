import { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import {
	isTerraformingPreviewSearch,
	navigateBackToGame,
	PREVIEW_ROUTE_CHANGE_EVENT,
} from './utils/terraformingPreviewNavigation';
import './index.css';

const TerraformingPreview = lazy(() =>
	import('./components/TerraformingPreview').then((m) => ({ default: m.TerraformingPreview })),
);

function TerraformingLoadingFallback() {
	return (
		<div
			dir="rtl"
			className="min-h-[100dvh] w-full bg-[#060812] text-amber-200 flex flex-col items-center justify-center gap-3 p-6"
		>
			<div className="h-9 w-9 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
			<span className="text-sm font-bold">در حال بارگذاری کارگاه زمین‌سازی…</span>
		</div>
	);
}

function RootEntry() {
	const [isTerraformingPreview, setIsTerraformingPreview] = useState<boolean>(() =>
		isTerraformingPreviewSearch(typeof window !== 'undefined' ? window.location.search : ''),
	);

	useEffect(() => {
		if (typeof window === 'undefined') {
			return;
		}
		const syncPreviewMode = () => {
			setIsTerraformingPreview(isTerraformingPreviewSearch(window.location.search));
		};
		window.addEventListener('popstate', syncPreviewMode);
		window.addEventListener(PREVIEW_ROUTE_CHANGE_EVENT, syncPreviewMode);
		return () => {
			window.removeEventListener('popstate', syncPreviewMode);
			window.removeEventListener(PREVIEW_ROUTE_CHANGE_EVENT, syncPreviewMode);
		};
	}, []);

	return isTerraformingPreview ? (
		<Suspense fallback={<TerraformingLoadingFallback />}>
			<TerraformingPreview onBackToGame={navigateBackToGame} />
		</Suspense>
	) : (
		<App />
	);
}

createRoot(document.getElementById('root')!).render(<RootEntry />);
