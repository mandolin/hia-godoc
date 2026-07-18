package profile

// DefaultDisplayName is used when a profile has no name.
const DefaultDisplayName = "anonymous"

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
