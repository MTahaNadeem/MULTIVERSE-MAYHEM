# 0.9 private build

Based on v0.8.1 at 8bf72e07814d5a225af1f2be805b4d576cd82835. Includes the runtime, local assets, vendored dependencies and tests. Historical audit images and the old CC0 test fixture are omitted.

- 17 requested fighters and Sasuke. All 18 use the shared combat motion library. The original rigless Doraemon, Ben 10 and Shinchan received custom skin weights. Doraemon and Ben 10 also received vertex colors. Naruto and Sasuke were separated and several skeletons were rebuilt to remove control bones. The models vary in source quality. Small hands, cloth, capes, hair and held objects can clip.
- Each kit adapts the existing combat mechanics, AI, special effects and character archetypes. Transformations use in-game auras and stat changes. Separate transformed models and bespoke animated cutscenes are not included.
- Browser portraits are pre-rendered from the same fighters. The title, picker, quick opponents and setup prioritize these assets. Room participants must run matching builds. The standalone file has no independent network service.
- All 153 balanced matchups completed with no reported simulation issues. See tests/private-report.txt. The base team suite and replay tests are separate. Hardware performance, remote rooms and four physical controllers have not been tested.
