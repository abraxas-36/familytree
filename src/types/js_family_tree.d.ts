// The package sends bundlers its older UMD build, whose exports they cannot read. This names the ES module instead.
declare module '@benportner/js_family_tree/dist/js_family_tree.esm.js' {
  export * from '@benportner/js_family_tree';
}
