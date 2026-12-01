export const storyAccessSelect = `SELECT stories.id, stories.revision, stories.title,
  stories.creator_user_id, owner.email AS owner_email,
  owner.display_name AS owner_display_name,
  stories.visibility, stories.edit_policy, stories.comment_policy,
  actor.id AS actor_id, actor.role AS actor_role, permission.role AS collaborator_role,
  stories.start_date_time, stories.created_at, stories.updated_at
  FROM stories
  JOIN users AS owner ON owner.id = stories.creator_user_id
  LEFT JOIN users AS actor ON actor.id = $2
  LEFT JOIN story_user_permissions AS permission
    ON permission.story_id = stories.id AND permission.user_id = actor.id`;
