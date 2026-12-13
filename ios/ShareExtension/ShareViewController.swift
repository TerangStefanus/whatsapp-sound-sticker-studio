import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let titleLabel = UILabel()
    private let status = UILabel()
    private let submit = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        titleLabel.text = "Send to Sound Sticker Studio"
        titleLabel.font = .preferredFont(forTextStyle: .headline)
        titleLabel.numberOfLines = 0
        status.text = "Save a copy of your selected media or source link to Studio."
        status.numberOfLines = 0
        submit.setTitle("Import into Studio", for: .normal)
        submit.addTarget(self, action: #selector(importSharedItem), for: .touchUpInside)
        let cancel = UIButton(type: .system)
        cancel.setTitle("Cancel", for: .normal)
        cancel.addTarget(self, action: #selector(close), for: .touchUpInside)
        let stack = UIStackView(arrangedSubviews: [titleLabel, status, submit, cancel])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
            stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor)
        ])
    }

    @objc private func close() {
        extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
    }

    @objc private func importSharedItem() {
        submit.isEnabled = false
        status.text = "Reading shared item…"
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
        guard let store = try? IntakeStore.shared() else { finish(.failure(IntakeError.appGroup)); return }
        for provider in providers {
            let types = provider.registeredTypeIdentifiers.compactMap { UTType($0) }
            if let type = types.first(where: { IntakeItem.Kind(type: $0) != nil }) {
                let suggestedName = provider.suggestedName
                provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, error in
                    // The URL returned by the provider expires when this callback returns.
                    self.finish(Result {
                        if let error { throw error }
                        guard let url else { throw IntakeError.empty }
                        return try store.save(source: url, type: type, name: suggestedName)
                    })
                }
                return
            }
        }
        for type in [UTType.url, UTType.plainText] {
            if let provider = providers.first(where: { $0.hasItemConformingToTypeIdentifier(type.identifier) }) {
                provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { value, error in
                    self.finish(Result {
                        if let error { throw error }
                        if let url = value as? URL, !url.isFileURL { return try store.save(text: url.absoluteString) }
                        if let string = value as? String { return try store.save(text: string) }
                        throw IntakeError.unsupported
                    })
                }
                return
            }
        }
        finish(.failure(IntakeError.unsupported))
    }

    private func finish(_ result: Result<IntakeItem, Error>) {
        DispatchQueue.main.async {
            switch result {
            case .success:
                self.status.text = "Saved. Open Sound Sticker Studio to continue."
                self.submit.setTitle("Done", for: .normal)
                self.submit.removeTarget(self, action: #selector(self.importSharedItem), for: .touchUpInside)
                self.submit.addTarget(self, action: #selector(self.close), for: .touchUpInside)
            case .failure(let error):
                self.status.text = (error as? IntakeError)?.errorDescription ?? "Could not read the shared item. Try choosing it in Studio."
            }
            self.submit.isEnabled = true
        }
    }
}
