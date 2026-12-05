package scoring

import (
	"fmt"
	"strings"

	"consensus/internal/models"
)

// MaxRubricDimensions caps how many dimensions one rubric may have, and
// MaxDimensionNameLength how long a dimension's name may be.
const (
	MaxRubricDimensions    = 20
	MaxDimensionNameLength = 80
)

// ValidateRubric checks a rubric supplied when creating a session and
// returns a cleaned copy: names trimmed, and scale_max dropped from
// pass/fail dimensions, where it means nothing. Names must be unique
// (case-insensitively), because scores are stored keyed by name. Scales
// run from 1 to scale_max, so scale_max must be at least 2.
func ValidateRubric(rubric []models.RubricDimension) ([]models.RubricDimension, error) {
	if len(rubric) > MaxRubricDimensions {
		return nil, fmt.Errorf("a rubric can have at most %d dimensions", MaxRubricDimensions)
	}

	out := make([]models.RubricDimension, 0, len(rubric))
	seen := map[string]bool{}
	for _, dim := range rubric {
		dim.Name = strings.TrimSpace(dim.Name)
		if dim.Name == "" {
			return nil, fmt.Errorf("every rubric dimension needs a name")
		}
		if len(dim.Name) > MaxDimensionNameLength {
			return nil, fmt.Errorf("rubric dimension names must be %d characters or fewer", MaxDimensionNameLength)
		}
		key := strings.ToLower(dim.Name)
		if seen[key] {
			return nil, fmt.Errorf("rubric dimension %q appears more than once", dim.Name)
		}
		seen[key] = true

		switch dim.Type {
		case models.RubricTypeScale:
			if dim.ScaleMax < 2 || dim.ScaleMax > models.MaxScaleMax {
				return nil, fmt.Errorf("%q needs a scale_max between 2 and %d", dim.Name, models.MaxScaleMax)
			}
		case models.RubricTypePassFail:
			dim.ScaleMax = 0
		default:
			return nil, fmt.Errorf(`rubric dimension type must be "scale" or "pass_fail"`)
		}
		out = append(out, dim)
	}
	return out, nil
}

// ValidateThreshold checks a disagreement threshold: the score gap on a
// scale dimension at which an item is flagged. It must be positive; at 0
// every scored item would be flagged.
func ValidateThreshold(threshold float64) error {
	if !(threshold > 0) {
		return fmt.Errorf("disagreement_threshold must be greater than 0")
	}
	return nil
}
