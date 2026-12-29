const rules = {
  mozilla: 'h1.m24-c-flag-title{text-wrap:balance!important;overflow-wrap:anywhere}',
  github: 'h1[class*="Primer_Brand__Heading"]{text-wrap:balance!important;margin-block-end:0.4em!important}',
  stripe: 'h1.hero-section__title{text-wrap:pretty!important;overflow-wrap:break-word}',
  linear: 'h1.Text._1pOi_G_title{text-wrap:balance!important;margin-block-end:0.5em!important}'
};
export function copyFit(site) {
  if (!Object.hasOwn(rules,site)) throw Error(site);
  return '<style>'+rules[site]+'</style>';
}
