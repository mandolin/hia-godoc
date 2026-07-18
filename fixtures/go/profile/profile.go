package profile

// DefaultDisplayName is used when a profile has no name.
const DefaultDisplayName = "anonymous"

// DefaultProfile stores the package-level fallback profile.
var DefaultProfile = Profile{Name: DefaultDisplayName}

// Formatter formats a profile for display.
type Formatter interface {
	// Format renders a profile.
	Format(profile Profile) string
}

// Profile stores user profile data.
type Profile struct {
	// Name is the public display name.
	Name string
}

// DisplayName returns a formatted display name.
func DisplayName(profile Profile) string {
	if profile.Name == "" {
		return DefaultDisplayName
	}
	return profile.Name
}

// Label returns a decorated profile label.
func (profile Profile) Label() string {
	return "profile:" + DisplayName(profile)
}
