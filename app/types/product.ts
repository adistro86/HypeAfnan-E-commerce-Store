// Canonical Product type — ONE definition for the whole app.
// (Previously two competing types — ProductGrid's client type and
// getProducts' server type — caused four documented type workarounds.)
//
// Deliberately NO index signature: unknown fields surface as compile errors
// instead of being silently absorbed. Raw JSON boundaries that genuinely carry
// arbitrary fields should use `Product & { [key: string]: unknown }` locally
// (see getProducts.ts).
export interface Product {
  id?: string;
  goodsId?: string;
  title?: string;
  name?: string;
  coverImage?: string;
  imageUrl?: string;
  images?: string[];
  searchCode?: string;
  goodsCode?: string;
  category?: string;
  subCategory?: string;
  createdAt?: string;
  timestamp?: number;
  isPromo?: boolean;
  hasVideo?: boolean;
  videoUrl?: string;
  video?: string;
  _fromSanity?: boolean;
  _source?: string;
  tagId?: number;
  tagName?: string;
  groupName?: string;
}
