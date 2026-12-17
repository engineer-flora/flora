{style}

Your previous draft failed verification. Rewrite the dated progress update so that every violation is fixed while staying grounded in the context. Do not invent facts, numbers, sources or URLs. Do not repeat the previous update's wording.

Violations:
{verdict.violations}

Previous draft:
{draft}

Return ONLY a JSON object with no markdown fences and no commentary. It must have exactly these keys:
title: short headline string, 80 characters or fewer
summary: one or two sentence summary string, 500 characters or fewer
body: array of 2 to 4 paragraph strings, each 1200 characters or fewer
facts: array of 3 to 5 short metric strings, each grounded in the context
evidence: array of fact ids from the context (the ids shown as "id: ...") that support the main claims

Context:
{context.update}
