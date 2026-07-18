package profile

import "fmt"

func ExampleDisplayName() {
	fmt.Println(DisplayName(Profile{Name: "HIA"}))
	// Output:
	// HIA
}
