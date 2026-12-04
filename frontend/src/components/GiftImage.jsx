import React from "react";
import logo from "../assets/logo.webp";
export default function GiftImage({ src, alt = "", ...props }) {
  return <img {...props} src={src || logo} alt={alt} decoding="async" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = logo; }} />;
}
