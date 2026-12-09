-- Both forms of address use the same German stemming for issues and attachments.
CREATE OR REPLACE FUNCTION tc_search_lang(ws uuid) RETURNS regconfig LANGUAGE sql STABLE AS $$
    SELECT (CASE (SELECT settings->>'defaultLanguage' FROM workspaces WHERE id = ws)
        WHEN 'de' THEN 'german' WHEN 'de-x-du' THEN 'german'
        WHEN 'fr' THEN 'french' WHEN 'it' THEN 'italian' ELSE 'english' END)::regconfig
$$;
