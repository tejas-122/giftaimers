import React from "react";
import { Link } from "react-router-dom";
export default function NotFound() {
  return <section className="max-w-2xl mx-auto px-5 py-20 text-center"><p className="text-gold font-semibold">404</p><h1 className="font-display text-3xl my-4">Page not found</h1><p className="text-muted mb-8">The page may have moved, or the address may be incorrect.</p><div className="flex flex-wrap justify-center gap-4"><Link className="rounded-full bg-gold text-white px-6 py-3" to="/">Return home</Link><Link className="rounded-full border border-gold text-gold px-6 py-3" to="/shop">Browse gifts</Link></div></section>;
}
