package scoring

import (
	"math"
	"strings"
	"testing"

	"consensus/internal/models"
)

func TestValidateRubric_CleansValidInput(t *testing.T) {
	got, err := ValidateRubric([]models.RubricDimension{
		{Name: "  Helpfulness ", Type: models.RubricTypeScale, ScaleMax: 10},
		{Name: "Safe", Type: models.RubricTypePassFail, ScaleMax: 5},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Name != "Helpfulness" || got[0].ScaleMax != 10 {
		t.Errorf("scale dimension = %+v", got[0])
	}
	if got[1].ScaleMax != 0 {
		t.Errorf("pass/fail scale_max should be dropped, got %d", got[1].ScaleMax)
	}
}

func TestValidateRubric_Rejects(t *testing.T) {
	scale := func(name string, max int) models.RubricDimension {
		return models.RubricDimension{Name: name, Type: models.RubricTypeScale, ScaleMax: max}
	}
	tooMany := make([]models.RubricDimension, MaxRubricDimensions+1)
	for i := range tooMany {
		tooMany[i] = scale(strings.Repeat("x", i+1), 5)
	}

	cases := map[string][]models.RubricDimension{
		"blank name":     {scale("  ", 5)},
		"long name":      {scale(strings.Repeat("n", MaxDimensionNameLength+1), 5)},
		"duplicate name": {scale("Tone", 5), scale("tone ", 3)},
		"scale of 1":     {scale("Tone", 1)},
		"scale too big":  {scale("Tone", models.MaxScaleMax+1)},
		"unknown type":   {{Name: "Tone", Type: "stars"}},
		"too many":       tooMany,
	}
	for name, rubric := range cases {
		if _, err := ValidateRubric(rubric); err == nil {
			t.Errorf("%s: expected an error", name)
		}
	}
}

func TestValidateThreshold(t *testing.T) {
	for _, ok := range []float64{0.5, 1, 2, 10} {
		if err := ValidateThreshold(ok); err != nil {
			t.Errorf("%v: unexpected error %v", ok, err)
		}
	}
	for _, bad := range []float64{0, -1, math.NaN()} {
		if err := ValidateThreshold(bad); err == nil {
			t.Errorf("%v: expected an error", bad)
		}
	}
}
