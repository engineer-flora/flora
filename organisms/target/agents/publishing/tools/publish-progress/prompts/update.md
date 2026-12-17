{style}

Task: write one dated progress update for the Digital Flora website's Updates page, using the publication context below.

Use only facts, numbers, sources, URLs and events from the context. Every claim must be grounded in it. If something is unresolved or missing, say so plainly instead of smoothing over it. Do not repeat the previous update's wording.

Return ONLY a JSON object with no markdown fences and no commentary. It must have exactly these keys:
title: short headline string, 80 characters or fewer
summary: one or two sentence summary string, 500 characters or fewer
body: array of 2 to 4 paragraph strings, each 1200 characters or fewer
facts: array of 3 to 5 short metric strings, each grounded in the context
evidence: array of fact ids from the context (the ids shown as "id: ...") that support the main claims

Context:
{context.update}
