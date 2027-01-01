/**
 * HTML de otro servidor. Solo para campos que el backend entrega ya saneados
 * (`contentHtml`, `bioHtml`); nunca para texto escrito aquí.
 */
export function RemoteHtml({ html }: { html: string }) {
  return <div className="remote" dangerouslySetInnerHTML={{ __html: html }} />;
}
