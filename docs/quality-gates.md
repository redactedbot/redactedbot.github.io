# Quality gates

A change is ready for review when:

1. JavaScript syntax checks pass.
2. The automated Node.js test suite passes.
3. The project audit passes.
4. Source changes do not add debugging console output or source comments.
5. Configuration and documentation match the implemented behavior.
6. Browser-only behavior has been manually tested when affected.
7. The deployment workflow succeeds for the intended commit.

The automated suite is necessary but not sufficient for validating real media compatibility, iOS memory use, touchscreen interactions, and output playback.
