import { AssetType, MarketplaceName } from '../types';

export const ALL_MARKETPLACES: MarketplaceName[] = [
  'Adobe Stock',
  'Shutterstock',
  'Freepik',
  'Vecteezy',
  'iStock',
  'Alamy',
  'Creative Fabrica',
  'Envato',
];

export interface MarketplaceSearchLink {
  name: MarketplaceName;
  shortLabel: string;
  url: string;
  btnClass: string;
}

export function buildMarketplaceUrl(
  marketplace: MarketplaceName,
  query: string,
  assetType: AssetType | 'all' = 'all'
): string {
  const clean = query.trim().replace(/\s+/g, ' ');
  const encoded = encodeURIComponent(clean);
  const plusEncoded = clean
    .split(' ')
    .filter(Boolean)
    .map((w) => encodeURIComponent(w))
    .join('+');
  const slug = encodeURIComponent(
    clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );

  switch (marketplace) {
    case 'Adobe Stock': {
      const filter =
        assetType === 'image'
          ? '&filters%5Bcontent_type%3Aphoto%5D=1'
          : assetType === 'vector'
            ? '&filters%5Bcontent_type%3Azip_vector%5D=1'
            : assetType === 'illustration'
              ? '&filters%5Bcontent_type%3Aillustration%5D=1'
              : '';
      return `https://stock.adobe.com/search/images?k=${encoded}${filter}`;
    }
    case 'Shutterstock': {
      const typeParam =
        assetType === 'image'
          ? '?image_type=photo'
          : assetType === 'vector'
            ? '?image_type=vector'
            : assetType === 'illustration'
              ? '?image_type=illustration'
              : '';
      return `https://www.shutterstock.com/search/${slug || encoded}${typeParam}`;
    }
    case 'Freepik': {
      const typeParam =
        assetType === 'image'
          ? '&type=photo'
          : assetType === 'vector'
            ? '&type=vector'
            : assetType === 'illustration'
              ? '&type=illustration'
              : '';
      return `https://www.freepik.com/search?format=search&query=${encoded}${typeParam}`;
    }
    case 'Vecteezy': {
      const path = assetType === 'vector' || assetType === 'illustration' ? 'free-vector' : 'free-photos';
      return `https://www.vecteezy.com/${path}/${slug || encoded}`;
    }
    case 'iStock': {
      const mediaParam =
        assetType === 'image'
          ? '&mediatype=photography'
          : assetType === 'vector' || assetType === 'illustration'
            ? '&mediatype=illustration'
            : '';
      return `https://www.istockphoto.com/search/2/image?phrase=${encoded}${mediaParam}`;
    }
    case 'Alamy':
      return `https://www.alamy.com/stock-photo/${slug || encoded}.html`;
    case 'Creative Fabrica':
      return `https://www.creativefabrica.com/search/?q=${plusEncoded || encoded}`;
    case 'Envato': {
      const envatoPath =
        assetType === 'image'
          ? 'photos'
          : assetType === 'vector'
            ? 'vectors'
            : assetType === 'illustration'
              ? 'graphics'
              : 's';
      return `https://elements.envato.com/${envatoPath}/${plusEncoded || encoded}`;
    }
    default:
      return `https://stock.adobe.com/search/images?k=${encoded}`;
  }
}

const MARKETPLACE_STYLES: Record<MarketplaceName, { shortLabel: string; btnClass: string }> = {
  'Adobe Stock': { shortLabel: 'ADOBE STOCK', btnClass: 'bg-orange-500 hover:bg-orange-400 text-stone-950' },
  Shutterstock: { shortLabel: 'SHUTTERSTOCK', btnClass: 'bg-rose-600 hover:bg-rose-500 text-white' },
  Freepik: { shortLabel: 'FREEPIK', btnClass: 'bg-sky-600 hover:bg-sky-500 text-white' },
  Vecteezy: { shortLabel: 'VECTEEZY', btnClass: 'bg-emerald-600 hover:bg-emerald-500 text-white' },
  iStock: { shortLabel: 'ISTOCK', btnClass: 'bg-teal-600 hover:bg-teal-500 text-white' },
  Alamy: { shortLabel: 'ALAMY', btnClass: 'bg-amber-500 hover:bg-amber-400 text-stone-950' },
  'Creative Fabrica': { shortLabel: 'CREATIVE FABRICA', btnClass: 'bg-purple-600 hover:bg-purple-500 text-white' },
  Envato: { shortLabel: 'ENVATO', btnClass: 'bg-lime-500 hover:bg-lime-400 text-stone-950' },
};

export function buildAllMarketplaceLinks(
  query: string,
  assetType: AssetType | 'all' = 'all'
): MarketplaceSearchLink[] {
  return ALL_MARKETPLACES.map((name) => ({
    name,
    shortLabel: MARKETPLACE_STYLES[name].shortLabel,
    url: buildMarketplaceUrl(name, query, assetType),
    btnClass: MARKETPLACE_STYLES[name].btnClass,
  }));
}

export interface MarketplaceTopSellingLink extends MarketplaceSearchLink {
  compactLabel: string;
  chipClass: string;
}

const COMPACT_CHIP_STYLES: Record<MarketplaceName, { compactLabel: string; chipClass: string }> = {
  'Adobe Stock': {
    compactLabel: 'ADOBE',
    chipClass: 'bg-orange-500 text-stone-950 hover:bg-orange-400',
  },
  Shutterstock: {
    compactLabel: 'SHTR',
    chipClass: 'bg-rose-500 text-white hover:bg-rose-400',
  },
  Freepik: {
    compactLabel: 'FPK',
    chipClass: 'bg-sky-500 text-stone-950 hover:bg-sky-400',
  },
  Vecteezy: {
    compactLabel: 'VCTZ',
    chipClass: 'bg-emerald-500 text-stone-950 hover:bg-emerald-400',
  },
  iStock: {
    compactLabel: 'ISTK',
    chipClass: 'bg-teal-400 text-stone-950 hover:bg-teal-300',
  },
  Alamy: {
    compactLabel: 'ALMY',
    chipClass: 'bg-amber-400 text-stone-950 hover:bg-amber-300',
  },
  'Creative Fabrica': {
    compactLabel: 'CF',
    chipClass: 'bg-purple-500 text-white hover:bg-purple-400',
  },
  Envato: {
    compactLabel: 'ENVT',
    chipClass: 'bg-lime-400 text-stone-950 hover:bg-lime-300',
  },
};

/**
 * Returns a direct marketplace search URL sorted by Top Selling / Most Downloaded / Most Popular.
 */
export function buildTopSellingMarketplaceUrl(
  marketplace: MarketplaceName,
  query: string,
  assetType: AssetType | 'all' = 'all'
): string {
  const base = buildMarketplaceUrl(marketplace, query, assetType);
  const sep = base.includes('?') ? '&' : '?';

  switch (marketplace) {
    case 'Adobe Stock':
      return `${base}${sep}order=nb_downloads`;
    case 'Shutterstock':
      return `${base}${sep}sort=popular`;
    case 'Freepik':
      return `${base}${sep}order=popular`;
    case 'Vecteezy':
      return `${base}${sep}sort=popular`;
    case 'iStock':
      return `${base}${sep}sort=mostpopular`;
    case 'Alamy':
      return `${base}${sep}sortBy=mostpopular`;
    case 'Creative Fabrica':
      return `${base}${sep}orderby=popular`;
    case 'Envato':
      return `${base}${sep}sort=popular`;
    default:
      return base;
  }
}

export function buildAllTopSellingLinks(
  query: string,
  assetType: AssetType | 'all' = 'all'
): MarketplaceTopSellingLink[] {
  return ALL_MARKETPLACES.map((name) => ({
    name,
    shortLabel: MARKETPLACE_STYLES[name].shortLabel,
    compactLabel: COMPACT_CHIP_STYLES[name].compactLabel,
    url: buildTopSellingMarketplaceUrl(name, query, assetType),
    btnClass: MARKETPLACE_STYLES[name].btnClass,
    chipClass: COMPACT_CHIP_STYLES[name].chipClass,
  }));
}

