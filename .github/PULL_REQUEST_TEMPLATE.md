## Summary

Describe the change and its user impact.

## Related issue

Link the issue through GitHub's **Development** field. Do not use `Closes #...` in this description.

## Type of change

- [ ] Bug fix
- [ ] Feature
- [ ] Documentation
- [ ] Refactoring or maintenance
- [ ] Breaking change (include migration guidance)

## Compatibility and test matrix

- MySQL server/version tested:
- Node.js version(s) tested:
- Driver or other relevant environment details:

The documented target is MySQL 8.4. MariaDB compatibility is unverified; list it only as an explicitly tested environment, not as a support claim.

## Validation

Check the commands relevant to this change and list any additional checks:

- [ ] `npm test` (build, lint, typecheck, scripts, unit/integration, type and package checks)
- [ ] `npm run test:coverage` (LCOV report; no CI percentage threshold)
- [ ] `npm run test:coverage:strict` (local 100% coverage gate)
- [ ] Documentation updated where relevant

## Checklist

- [ ] Tests cover changed behavior where applicable.
- [ ] No credentials, connection strings, tokens, or other secrets are included.
- [ ] The PR title and commits use `#<issue number>: <Capitalized imperative title>`.
- [ ] The related issue is linked through the pull request's **Development** field.
