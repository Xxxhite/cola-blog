class DiaryGallery extends HTMLElement {
	private readonly narrowScreen = window.matchMedia("(max-width: 480px)");
	private images: HTMLElement[] = [];

	connectedCallback() {
		this.images = Array.from(
			this.querySelectorAll<HTMLElement>(".diary-image"),
		);
		if (this.images.length < 2) {
			return;
		}

		this.addEventListener("load", this.updateLoadedImage, true);
		this.narrowScreen.addEventListener("change", this.layoutRows);
		for (const item of this.images) {
			const image = item.querySelector("img");
			if (image) {
				this.updateRatio(image);
			}
		}
		this.layoutRows();
	}

	disconnectedCallback() {
		this.removeEventListener("load", this.updateLoadedImage, true);
		this.narrowScreen.removeEventListener("change", this.layoutRows);
	}

	private updateLoadedImage = (event: Event) => {
		if (event.target instanceof HTMLImageElement) {
			this.updateRatio(event.target);
		}
	};

	private updateRatio(image: HTMLImageElement) {
		if (image.naturalWidth && image.naturalHeight) {
			const ratio = Math.max(4 / 3, image.naturalWidth / image.naturalHeight);
			image
				.closest<HTMLElement>(".diary-image")
				?.style.setProperty("--diary-image-ratio", String(ratio));
		}
	}

	private layoutRows = () => {
		const narrow = this.narrowScreen.matches;
		const rows = document.createDocumentFragment();
		let start = 0;
		while (start < this.images.length) {
			const remaining = this.images.length - start;
			let count = Math.min(remaining, 2);
			if (narrow && this.images.length === 3 && start === 0) {
				count = 1;
			} else if (!narrow && remaining >= 3 && remaining !== 4) {
				// Leave two pairs when four images remain, so a wide row never ends alone.
				count = 3;
			}

			const row = document.createElement("div");
			row.className = "diary-image-row";
			row.append(...this.images.slice(start, start + count));
			rows.append(row);
			start += count;
		}
		this.replaceChildren(rows);
	};
}

if (!customElements.get("diary-gallery")) {
	customElements.define("diary-gallery", DiaryGallery);
}
