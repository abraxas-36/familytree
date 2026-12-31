/** The named fields of a JSON body, or null unless all of them are short texts. */
export async function textFields<Field extends string>(request: Request, fields: Field[]): Promise<Record<Field, string> | null> {
  const body = await request.json().catch(() => null);
  return fields.every(field => typeof body?.[field] === 'string' && body[field].length <= 200) ? body : null;
}
