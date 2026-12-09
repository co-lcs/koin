export const NAV_ITEMS = [
	{ href: '/', label: 'Accueil', icon: 'n-home' },
	{ href: '/enveloppes', label: 'Enveloppes', icon: 'n-env' },
	{ href: '/graphes', label: 'Graphes', icon: 'n-chart' },
	{ href: '/comptes', label: 'Comptes', icon: 'n-acc' }
] as const;

export const ADD_HREF = '/ajouter';

/** Whether `pathname` belongs to the nav entry `href` (the home entry only matches exactly). */
export function isActive(href: string, pathname: string): boolean {
	return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}
