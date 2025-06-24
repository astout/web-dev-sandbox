# Create Apple Music Playlist from Setlist.fm Setlist

This script creates an Apple Music playlist from a Setlist.fm setlist.

## Prerequisites

- Node.js
    - v20+
- Paid Apple Developer Account
    - Apple Developer Team ID
    - Apple MusicKit Media Key
    - Download your private key (`.p8` file) and place it in the project root
- Setlist.fm API key
    - Get your API key from [Setlist.fm](https://www.setlist.fm/api)

## Usage

1. Clone the repository
2. Install dependencies
3. Place your `.p8` private key file in the project root (the script will use the first `.p8` file it finds)
4. Copy `.env.example` to `.env` and fill in your values (environment variables are loaded automatically using `dotenv`)
5. Run the script

## License

This project is licensed under the MIT License - see the [LICENSE.md](LICENSE.md) file for details.
