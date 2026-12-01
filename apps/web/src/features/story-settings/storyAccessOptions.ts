export const visibilityOptions = [
  'public',
  'unlisted',
  'authenticated',
  'invitation',
  'private',
] as const;

export const editOptions = ['authenticated', 'collaborators', 'owner'] as const;
export const commentOptions = ['readers', 'editors'] as const;
